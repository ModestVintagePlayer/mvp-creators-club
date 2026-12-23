import { mkdir } from "node:fs/promises";
import path from "node:path";

export function dataDir(): string {
  const configured = process.env.DATA_DIR?.trim();
  if (configured) return path.resolve(configured);
  if (process.env.RENDER === "true") return "/var/data";
  return path.resolve(process.cwd(), "data");
}

export function pgliteDir(): string {
  return path.join(dataDir(), "pglite");
}

export function uploadsDir(): string {
  return path.join(dataDir(), "uploads");
}

export async function ensureDataDirs(): Promise<void> {
  await mkdir(pgliteDir(), { recursive: true });
  await mkdir(uploadsDir(), { recursive: true });
}

export function uploadFilePath(id: string): string {
  if (!/^up_[a-z0-9]+$/i.test(id)) {
    throw new Error("Invalid upload id");
  }
  const root = uploadsDir();
  const resolved = path.resolve(root, id);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new Error("Invalid upload path");
  }
  return resolved;
}
