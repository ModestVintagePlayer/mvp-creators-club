import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { currentCreator } from "@/lib/auth";
import { stage1AgreementSigned } from "@/lib/onboarding";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { UPLOAD_CHUNK_BYTES, chunkDir, chunkPath } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);
  if (!(await stage1AgreementSigned(creator.id))) return bad("Please accept your Partnership Agreement first.");

  const uploadId = request.headers.get("x-upload-id") || "";
  const index = Number(request.headers.get("x-chunk-index"));
  if (!/^up_[a-z0-9]+$/i.test(uploadId) || !Number.isInteger(index) || index < 0) {
    return bad("Please restart this upload.");
  }

  let meta: { creatorId: string; byteSize: number };
  try {
    meta = JSON.parse(await readFile(`${chunkDir(uploadId)}/meta.json`, "utf8")) as { creatorId: string; byteSize: number };
  } catch {
    return bad("Please restart this upload.");
  }
  if (meta.creatorId !== creator.id) return bad("Please restart this upload.", 403);

  const length = Number(request.headers.get("content-length") || 0);
  if (!Number.isFinite(length) || length <= 0 || length > UPLOAD_CHUNK_BYTES + 1024) {
    return bad("That upload chunk is too large.", 413);
  }
  if (!request.body) return bad("Please retry this upload chunk.");

  const destination = chunkPath(uploadId, index);
  const partial = `${destination}.part`;
  await pipeline(Readable.fromWeb(request.body as never), createWriteStream(partial));
  const { rename } = await import("node:fs/promises");
  await rename(partial, destination);
  return json({ ok: true, index });
}
