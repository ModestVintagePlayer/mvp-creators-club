const ADMIN_EMAILS = ["josh@themvp.co.nz", "info@themvp.co.nz"] as const;

export function adminEmails(): string[] {
  return [...ADMIN_EMAILS];
}

export function isAdminEmail(email: string | null | undefined): boolean {
  const normalized = email?.trim().toLowerCase() || "";
  return Boolean(normalized) && adminEmails().includes(normalized);
}
