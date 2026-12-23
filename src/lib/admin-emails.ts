import { isEmail } from "./http";

const DEFAULT_ADMIN_EMAILS = "josh@themvp.co.nz,info@themvp.co.nz";

export function adminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS?.trim() || DEFAULT_ADMIN_EMAILS;
  const emails = raw
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => isEmail(value));
  return [...new Set(emails)];
}

export function isAdminEmail(email: string | null | undefined): boolean {
  const normalized = email?.trim().toLowerCase() || "";
  return Boolean(normalized) && adminEmails().includes(normalized);
}
