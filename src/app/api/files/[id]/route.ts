import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { currentAdmin, currentCreator } from "@/lib/auth";
import { uploadFilePath, uploadsDir } from "@/lib/data-dir";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { sqlOne } from "@/lib/db";

export const dynamic = "force-dynamic";

let sharpActive = 0;
const sharpWaiters: Array<() => void> = [];

async function withSharpSlot<T>(task: () => Promise<T>): Promise<T> {
  if (sharpActive >= 2) {
    await new Promise<void>((resolve) => sharpWaiters.push(resolve));
  } else {
    sharpActive += 1;
  }
  try {
    return await task();
  } finally {
    const next = sharpWaiters.shift();
    if (next) next();
    else sharpActive -= 1;
  }
}

async function imageThumb(id: string, filePath: string): Promise<Buffer | null> {
  try {
    const dir = path.join(uploadsDir(), "thumbs");
    const thumbPath = path.join(dir, `${id}-480.webp`);
    const cached = await readFile(thumbPath).catch(() => null);
    if (cached) return cached;
    return await withSharpSlot(async () => {
      const again = await readFile(thumbPath).catch(() => null);
      if (again) return again;
      const sharp = (await import("sharp")).default;
      const thumb = await sharp(filePath).rotate().resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
      await mkdir(dir, { recursive: true });
      const partial = `${thumbPath}.${process.pid}.${Date.now()}.part`;
      await writeFile(partial, thumb);
      await rename(partial, thumbPath);
      return thumb;
    });
  } catch {
    return null;
  }
}

function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header || !header.startsWith("bytes=")) return null;
  const [startRaw, endRaw] = header.slice(6).split("-");
  const start = startRaw ? Number(startRaw) : 0;
  const end = endRaw ? Number(endRaw) : size - 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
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
    byte_size: number;
  }>("select creator_id, mime_type, filename, storage, asset_path, bytes, byte_size from content_uploads where id = $1", [id]);
  if (!row) return new Response("Not found", { status: 404 });

  const admin = await currentAdmin();
  const creator = await currentCreator();
  if (!admin && creator?.id !== row.creator_id) return new Response("Not found", { status: 404 });

  const asciiName = row.filename.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "") || "content";
  const headers = {
    "content-type": row.mime_type,
    "content-disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
    "cache-control": "private, max-age=120",
    "accept-ranges": "bytes",
  };

  const wantsThumb = new URL(request.url).searchParams.get("thumb") === "1" && row.mime_type.startsWith("image/");
  if (wantsThumb && row.storage === "disk") {
    const filePath = row.asset_path || uploadFilePath(id);
    const thumb = await imageThumb(id, filePath);
    if (thumb) {
      return new Response(new Uint8Array(thumb), {
        headers: { ...headers, "content-type": "image/webp", "content-length": String(thumb.byteLength) },
      });
    }
  }

  if (row.storage === "disk") {
    const filePath = row.asset_path || uploadFilePath(id);
    const info = await stat(filePath).catch(() => null);
    if (!info) return new Response("Not found", { status: 404 });
    const range = parseRange(request.headers.get("range"), info.size);
    if (range) {
      const stream = createReadStream(filePath, { start: range.start, end: range.end });
      return new Response(Readable.toWeb(stream) as ReadableStream, {
        status: 206,
        headers: {
          ...headers,
          "content-range": `bytes ${range.start}-${range.end}/${info.size}`,
          "content-length": String(range.end - range.start + 1),
        },
      });
    }
    const stream = createReadStream(filePath);
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      headers: { ...headers, "content-length": String(info.size) },
    });
  }

  if (!row.bytes) return new Response("Not found", { status: 404 });
  const body = Buffer.isBuffer(row.bytes) ? new Uint8Array(row.bytes) : new Uint8Array(row.bytes);
  return new Response(body, { headers: { ...headers, "content-length": String(body.byteLength) } });
}
