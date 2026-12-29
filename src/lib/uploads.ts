import { mkdir, readdir, rm, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { adminNotificationEmail } from "./admin-notify";
import { dataDir, ensureDataDirs, uploadsDir } from "./data-dir";
import { sql, sqlOne } from "./db";
import { sendAndLog } from "./email";

export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;
export const MIN_FREE_DISK_BYTES = Math.round(1.5 * 1024 * 1024 * 1024);
export const STORAGE_WARN_BYTES = 4 * 1024 * 1024 * 1024;
const STORAGE_ALERT_KEY = "storage_low_alert_sent";
const STORAGE_WARN_KEY = "storage_warn_alert_sent";

export function maxCreatorUploads(): number {
  const raw = Number(process.env.MAX_CREATOR_UPLOADS);
  return Number.isFinite(raw) && raw > 0 ? raw : 500;
}

export function maxImageBytes(): number {
  const raw = Number(process.env.MAX_IMAGE_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : 25 * 1024 * 1024;
}

export function maxVideoBytes(): number {
  const raw = Number(process.env.MAX_VIDEO_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : 500 * 1024 * 1024;
}

export function chunksRoot(): string {
  return path.join(uploadsDir(), "chunks");
}

export function chunkDir(uploadId: string): string {
  if (!/^up_[a-z0-9]+$/i.test(uploadId)) throw new Error("Invalid upload id");
  const root = chunksRoot();
  const resolved = path.resolve(root, uploadId);
  if (!resolved.startsWith(root + path.sep)) throw new Error("Invalid upload path");
  return resolved;
}

export function chunkPath(uploadId: string, index: number): string {
  if (!Number.isInteger(index) || index < 0 || index > 10_000) throw new Error("Invalid chunk index");
  return path.join(chunkDir(uploadId), String(index));
}

export async function ensureUploadDirs(): Promise<void> {
  await ensureDataDirs();
  await mkdir(chunksRoot(), { recursive: true });
}

export async function freeDiskBytes(): Promise<number> {
  const stats = await statfs(dataDir());
  return Number(stats.bavail) * Number(stats.bsize);
}

export async function assertDiskSpace(neededBytes: number): Promise<void> {
  const free = await freeDiskBytes();
  const fits = free - neededBytes >= MIN_FREE_DISK_BYTES;
  await syncStorageAlerts(free, fits);
  if (!fits) {
    await notifyLowStorageOnce(free);
    throw new Error("Storage is too low to accept this upload. Please try again later.");
  }
}

async function syncStorageAlerts(freeBytes: number, fits: boolean): Promise<void> {
  if (freeBytes >= STORAGE_WARN_BYTES) {
    await sql("delete from app_kv where key = $1", [STORAGE_WARN_KEY]).catch(() => undefined);
  }
  if (fits) {
    await sql("delete from app_kv where key = $1", [STORAGE_ALERT_KEY]).catch(() => undefined);
  }
  if (freeBytes >= STORAGE_WARN_BYTES) {
    return;
  }
  const existing = await sqlOne<{ value: string }>("select value from app_kv where key = $1", [STORAGE_WARN_KEY]);
  if (existing?.value === "1") return;
  await sql(
    `insert into app_kv (key, value, updated_at) values ($1, '1', now())
     on conflict (key) do update set value = '1', updated_at = now()`,
    [STORAGE_WARN_KEY],
  );
  const freeGb = (freeBytes / (1024 * 1024 * 1024)).toFixed(2);
  await sendAndLog({
    template: "content_uploaded",
    to: adminNotificationEmail(),
    subject: "Creator Hub storage is getting low",
    html: `<p>Creator Hub free disk space is about ${freeGb} GB. Uploads still work, but space should be checked soon.</p>`,
    text: `Creator Hub free disk space is about ${freeGb} GB. Uploads still work, but space should be checked soon.`,
  }).catch(() => undefined);
}

export async function claimCreatorUploadEmail(creatorId: string): Promise<boolean> {
  try {
    const key = `upload_mail:${creatorId}`;
    const claimed = await sqlOne<{ key: string }>(
      `insert into app_kv (key, value, updated_at) values ($1, '1', now())
       on conflict (key) do update set value = '1', updated_at = now()
       where app_kv.updated_at < now() - interval '30 minutes'
       returning key`,
      [key],
    );
    return Boolean(claimed);
  } catch {
    return false;
  }
}

async function notifyLowStorageOnce(freeBytes: number): Promise<void> {
  const existing = await sqlOne<{ value: string }>("select value from app_kv where key = $1", [STORAGE_ALERT_KEY]);
  if (existing?.value === "1") return;
  await sql(
    `insert into app_kv (key, value, updated_at) values ($1, '1', now())
     on conflict (key) do update set value = '1', updated_at = now()`,
    [STORAGE_ALERT_KEY],
  );
  const freeGb = (freeBytes / (1024 * 1024 * 1024)).toFixed(2);
  await sendAndLog({
    template: "content_uploaded",
    to: adminNotificationEmail(),
    subject: "Creator Hub storage is low",
    html: `<p>Creator Hub disk space is low. About ${freeGb} GB remains. Uploads are being refused until more space is available.</p>`,
    text: `Creator Hub disk space is low. About ${freeGb} GB remains. Uploads are being refused until more space is available.`,
  }).catch(() => undefined);
}

export async function cleanupAbandonedChunks(maxAgeMs = 24 * 60 * 60 * 1000): Promise<void> {
  await ensureUploadDirs();
  const entries = await readdir(chunksRoot(), { withFileTypes: true }).catch(() => []);
  const now = Date.now();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(chunksRoot(), entry.name);
    const info = await stat(dir).catch(() => null);
    if (!info) continue;
    if (now - info.mtimeMs > maxAgeMs) {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

export async function removeChunkDir(uploadId: string): Promise<void> {
  await rm(chunkDir(uploadId), { recursive: true, force: true }).catch(() => undefined);
}
