import { mkdir, writeFile } from "node:fs/promises";
import { currentCreator } from "@/lib/auth";
import { stage1AgreementSigned } from "@/lib/onboarding";
import { sqlOne } from "@/lib/db";
import { assertSameOrigin, bad, cleanText, json } from "@/lib/http";
import { newId } from "@/lib/ids";
import {
  UPLOAD_CHUNK_BYTES,
  assertDiskSpace,
  chunkDir,
  cleanupAbandonedChunks,
  ensureUploadDirs,
  maxCreatorUploads,
  maxImageBytes,
  maxVideoBytes,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"]);

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);
  if (!(await stage1AgreementSigned(creator.id))) return bad("Please accept your Partnership Agreement first.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const filename = cleanText(body?.filename, 180);
  const mimeType = cleanText(body?.mimeType, 80);
  const kind = cleanText(body?.kind, 20) || "stills";
  const title = cleanText(body?.title, 140) || (kind === "video" ? "Product video" : "Product-in-use stills");
  const byteSize = Number(body?.byteSize);
  if (!filename || !ALLOWED.has(mimeType) || !Number.isFinite(byteSize) || byteSize <= 0) {
    return bad("Please choose a JPEG, PNG, WebP, MP4, MOV, or WebM file.");
  }
  const isVideo = mimeType.startsWith("video/");
  if (kind === "video" && !isVideo) return bad("Please upload a video file for the video deliverable.");
  if (kind !== "video" && isVideo) return bad("Please upload still images for the stills deliverable.");
  const limit = isVideo ? maxVideoBytes() : maxImageBytes();
  if (byteSize > limit) {
    return bad(isVideo ? "Videos must be 500 MB or smaller." : "Images must be 25 MB or smaller.");
  }

  const count = await sqlOne<{ count: string }>("select count(*)::text as count from content_uploads where creator_id = $1", [creator.id]);
  if (Number(count?.count || 0) >= maxCreatorUploads()) return bad("This Hub has reached its upload limit. Please contact MVP if you need to add more.");

  try {
    await cleanupAbandonedChunks();
    await assertDiskSpace(byteSize);
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Storage is too low to accept this upload.", 507);
  }

  const id = newId("up");
  await ensureUploadDirs();
  const dir = chunkDir(id);
  await mkdir(dir, { recursive: true });
  await writeFile(
    `${dir}/meta.json`,
    JSON.stringify({
      creatorId: creator.id,
      filename,
      mimeType,
      kind: kind === "video" ? "video" : "stills",
      title,
      byteSize,
      chunkSize: UPLOAD_CHUNK_BYTES,
      createdAt: Date.now(),
    }),
  );
  return json({ ok: true, id, chunkSize: UPLOAD_CHUNK_BYTES });
}
