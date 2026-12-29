import { createReadStream, createWriteStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { currentAdmin, currentCreator } from "@/lib/auth";
import { scheduleCreatorMailBatch } from "@/lib/creator-mail";
import { stage1AgreementSigned } from "@/lib/onboarding";
import { adminNotificationEmail } from "@/lib/admin-notify";
import { uploadFilePath } from "@/lib/data-dir";
import { sql, sqlOne } from "@/lib/db";
import { sendAndLog } from "@/lib/email";
import { assertSameOrigin, bad, json, publicOrigin } from "@/lib/http";
import { contentUploadedEmail } from "@/lib/mail-templates";
import { assertDiskSpace, chunkDir, chunkPath, claimCreatorUploadEmail, ensureUploadDirs, maxCreatorUploads, removeChunkDir } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);
  if (!(await stage1AgreementSigned(creator.id))) return bad("Please accept your Partnership Agreement first.");

  const body = (await request.json().catch(() => null)) as { id?: string } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^up_[a-z0-9]+$/i.test(id)) return bad("Please restart this upload.");

  let meta: {
    creatorId: string;
    filename: string;
    mimeType: string;
    kind: string;
    title: string;
    byteSize: number;
  };
  try {
    meta = JSON.parse(await readFile(`${chunkDir(id)}/meta.json`, "utf8")) as typeof meta;
  } catch {
    const already = await sqlOne<{ id: string }>("select id from content_uploads where id = $1 and creator_id = $2", [id, creator.id]);
    if (already) return json({ ok: true, id });
    return bad("Please restart this upload.");
  }
  if (meta.creatorId !== creator.id) return bad("Please restart this upload.", 403);

  const already = await sqlOne<{ id: string }>("select id from content_uploads where id = $1 and creator_id = $2", [id, creator.id]);
  if (already) return json({ ok: true, id });

  const count = await sqlOne<{ count: string }>("select count(*)::text as count from content_uploads where creator_id = $1", [creator.id]);
  if (Number(count?.count || 0) >= maxCreatorUploads()) return bad("This Hub has reached its upload limit. Please contact MVP if you need to add more.");

  try {
    await assertDiskSpace(meta.byteSize);
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Storage is too low to accept this upload.", 507);
  }

  const files = (await readdir(chunkDir(id))).filter((name) => /^\d+$/.test(name)).map(Number).sort((a, b) => a - b);
  if (files.length === 0) return bad("Please retry this upload.");
  for (let index = 0; index < files.length; index += 1) {
    if (files[index] !== index) return bad("Please retry the missing upload chunks.");
  }

  await ensureUploadDirs();
  const assetPath = uploadFilePath(id);
  const output = createWriteStream(assetPath);
  let written = 0;
  try {
    for (const index of files) {
      const source = chunkPath(id, index);
      const info = await stat(source);
      written += info.size;
      await pipeline(createReadStream(source), output, { end: false });
    }
    await new Promise<void>((resolve, reject) => {
      output.end(() => resolve());
      output.on("error", reject);
    });
  } catch {
    output.destroy();
    return bad("The upload could not be saved. Please try again.");
  }
  if (written !== meta.byteSize) {
    await removeChunkDir(id);
    return bad("The upload was incomplete. Please try again.");
  }

  const stage = creator.stage === "s2" || creator.stage === "paid" ? "s2" : "s1";
  await sql(
    `insert into content_uploads (
      id, creator_id, stage, kind, title, filename, mime_type, byte_size, storage, asset_path, bytes, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,'disk',$9,null,'pending')`,
    [id, creator.id, stage, meta.kind, meta.title, meta.filename, meta.mimeType, written, assetPath],
  ).catch(async (error) => {
    const already = await sqlOne<{ id: string }>("select id from content_uploads where id = $1 and creator_id = $2", [id, creator.id]);
    if (!already) throw error;
  });
  await removeChunkDir(id);

  const uploadCount = Number(count?.count || 0) + 1;
  const adminPreview = Boolean(await currentAdmin()) && Boolean(request.headers.get("cookie")?.includes("mvp_hub_preview="));
  if (!adminPreview) {
    await scheduleCreatorMailBatch({
      type: "content_received",
      creatorId: creator.id,
      uploadId: id,
      origin: publicOrigin(request),
    }).catch(() => undefined);
  }
  const shouldEmail = await claimCreatorUploadEmail(creator.id);
  if (!shouldEmail) return json({ ok: true, id });
  const mail = contentUploadedEmail({
    name: creator.full_name,
    email: creator.email,
    stage: stage === "s2" ? "Stage 2" : "Stage 1",
    filename: meta.filename,
    mimeType: meta.mimeType,
    kind: meta.kind === "video" ? "video" : "stills",
    uploadCount,
    uploadLimit: uploadCount,
    reviewUrl: `${publicOrigin(request)}/admin?tab=content`,
    instagram: creator.instagram,
    tiktok: creator.tiktok,
    youtube: creator.youtube,
  });
  await sendAndLog({ template: "content_uploaded", to: adminNotificationEmail(), creatorId: creator.id, ...mail }).catch(() => undefined);
  return json({ ok: true, id });
}
