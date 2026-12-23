import { readFile } from "node:fs/promises";
import { currentAdmin, currentCreator } from "@/lib/auth";
import { uploadFilePath } from "@/lib/data-dir";
import { sqlOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^up_[a-z0-9]+$/i.test(id) && !/^up_/.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const row = await sqlOne<{
    creator_id: string;
    mime_type: string;
    filename: string;
    storage: string;
    asset_path: string | null;
    bytes: Buffer | Uint8Array | null;
  }>("select creator_id, mime_type, filename, storage, asset_path, bytes from content_uploads where id = $1", [id]);
  if (!row) return new Response("Not found", { status: 404 });

  const admin = await currentAdmin();
  const creator = await currentCreator();
  if (!admin && creator?.id !== row.creator_id) return new Response("Not found", { status: 404 });

  let body: Uint8Array | null = null;
  if (row.bytes) {
    body = Buffer.isBuffer(row.bytes) ? new Uint8Array(row.bytes) : new Uint8Array(row.bytes);
  } else if (row.storage === "disk") {
    try {
      const file = await readFile(row.asset_path || uploadFilePath(id));
      body = new Uint8Array(file);
    } catch {
      body = null;
    }
  }
  if (!body) return new Response("Not found", { status: 404 });

  return new Response(body, {
    headers: {
      "content-type": row.mime_type,
      "content-disposition": `inline; filename="${row.filename.replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
    },
  });
}
