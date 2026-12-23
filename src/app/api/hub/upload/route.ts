import { writeFile } from "node:fs/promises";
import { currentCreator } from "@/lib/auth";
import { adminNotificationEmail } from "@/lib/admin-notify";
import { BodyTooLargeError, contentLengthExceeds, formDataLimited } from "@/lib/body-limit";
import { ensureDataDirs, uploadFilePath } from "@/lib/data-dir";
import { sql, sqlOne } from "@/lib/db";
import { sendAndLog } from "@/lib/email";
import { assertSameOrigin, bad, cleanText, json, publicOrigin } from "@/lib/http";
import { newId } from "@/lib/ids";
import { contentUploadedEmail } from "@/lib/mail-templates";

export const dynamic = "force-dynamic";

const MAX_IMAGE = 12 * 1024 * 1024;
const MAX_VIDEO = 40 * 1024 * 1024;
const MAX_BODY = MAX_VIDEO + 1024 * 1024;
const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);

  if (contentLengthExceeds(request, MAX_BODY)) {
    return bad("Uploads must be 40 MB or smaller.", 413);
  }

  const count = await sqlOne<{ count: string }>("select count(*)::text as count from content_uploads where creator_id = $1", [creator.id]);
  if (Number(count?.count || 0) >= 24) return bad("Upload limit reached for this creator.");

  let form: FormData;
  try {
    form = await formDataLimited(request, MAX_BODY);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return bad("Uploads must be 40 MB or smaller.", 413);
    return bad("Please choose a file to upload.");
  }

  const file = form.get("file");
  const kind = cleanText(form.get("kind"), 20) || "stills";
  const title = cleanText(form.get("title"), 140) || (kind === "video" ? "Product video" : "Product stills");
  const stage = creator.stage === "s2" || creator.stage === "paid" ? "s2" : "s1";

  if (!(file instanceof File)) return bad("Please choose a file to upload.");
  if (!ALLOWED.has(file.type)) return bad("Please upload a JPEG, PNG, WebP, MP4, MOV, or WebM file.");
  const isVideo = file.type.startsWith("video/");
  if (kind === "video" && !isVideo) return bad("Please upload a video file for the video deliverable.");
  if (kind !== "video" && isVideo) return bad("Please upload still images for the stills deliverable.");
  const limit = isVideo ? MAX_VIDEO : MAX_IMAGE;
  if (file.size <= 0 || file.size > limit) return bad(isVideo ? "Videos must be 40 MB or smaller." : "Images must be 12 MB or smaller.");

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length <= 0 || bytes.length > limit) {
    return bad(isVideo ? "Videos must be 40 MB or smaller." : "Images must be 12 MB or smaller.");
  }
  const id = newId("up");
  await ensureDataDirs();
  const assetPath = uploadFilePath(id);
  await writeFile(assetPath, bytes);
  await sql(
    `insert into content_uploads (
      id, creator_id, stage, kind, title, filename, mime_type, byte_size, storage, asset_path, bytes, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,'disk',$9,null,'pending')`,
    [id, creator.id, stage, kind === "video" ? "video" : kind === "social" ? "social" : "stills", title, file.name.slice(0, 180), file.type, bytes.length, assetPath],
  );
  const uploadCount = Number(count?.count || 0) + 1;
  const mail = contentUploadedEmail({
    name: creator.full_name,
    email: creator.email,
    stage: stage === "s2" ? "Stage 2" : "Stage 1",
    filename: file.name.slice(0, 180),
    mimeType: file.type,
    kind: kind === "video" ? "video" : "stills",
    uploadCount,
    uploadLimit: 24,
    reviewUrl: `${publicOrigin(request)}/admin?tab=content`,
    instagram: creator.instagram,
    tiktok: creator.tiktok,
    youtube: creator.youtube,
  });
  await sendAndLog({ template: "content_uploaded", to: adminNotificationEmail(), creatorId: creator.id, ...mail });
  return json({ ok: true, id });
}
