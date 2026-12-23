import { isEmail } from "./http";

export function adminNotificationEmail(): string {
  const configured = process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || "";
  if (configured && isEmail(configured)) return configured.toLowerCase();
  return "josh@themvp.co.nz";
}
