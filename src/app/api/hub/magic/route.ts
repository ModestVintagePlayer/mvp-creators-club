import { isAdminEmail } from "@/lib/admin-emails";
import { emailConfigured, issueAdminMagicLink, issueMagicLink, type CreatorRow } from "@/lib/auth";
import { sqlOne } from "@/lib/db";
import { sendAndLog } from "@/lib/email";
import { assertSameOrigin, bad, cleanText, clientIp, isEmail, json, publicOrigin } from "@/lib/http";
import { adminMagicLinkEmail, magicLinkEmail } from "@/lib/mail-templates";
import { takeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const EMAIL_UNAVAILABLE =
  "Email sign-in is currently being configured — contact josh@themvp.co.nz for access.";
const GENERIC_SENT = "If this email is approved, a private sign-in link is on its way.";
const RATE_LIMITED = "Please wait before requesting another sign-in link.";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;

  const ip = clientIp(request);
  const quarterHour = 15 * 60 * 1000;
  const hour = 60 * 60 * 1000;
  const ipAllowed =
    (await takeRateLimit(`magic:ip:${ip}`, 8, quarterHour)) &&
    (await takeRateLimit("magic:global", 40, hour));
  if (!ipAllowed) return bad(RATE_LIMITED, 429);

  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = cleanText(body?.email, 180).toLowerCase();
  if (!isEmail(email)) return bad("Please enter a valid email address.");

  const emailLimit = isAdminEmail(email) ? 6 : 3;
  const emailAllowed = await takeRateLimit(`magic:email:${email}`, emailLimit, hour);
  if (!emailAllowed) return bad(RATE_LIMITED, 429);

  if (!emailConfigured()) {
    return json({ ok: true, message: EMAIL_UNAVAILABLE });
  }

  const origin = publicOrigin(request);
  if (isAdminEmail(email)) {
    const token = await issueAdminMagicLink(email);
    const adminUrl = `${origin}/admin/enter?token=${encodeURIComponent(token)}`;
    const mail = adminMagicLinkEmail(adminUrl);
    await sendAndLog({ template: "admin_magic_link", to: email, ...mail });
    return json({ ok: true, message: GENERIC_SENT });
  }

  const creator = await sqlOne<CreatorRow>("select * from creators where email = $1", [email]);
  if (creator && creator.stage !== "pending" && creator.stage !== "declined" && !isAdminEmail(creator.email)) {
    const token = await issueMagicLink(creator.id);
    const hubUrl = `${origin}/hub/enter?token=${encodeURIComponent(token)}`;
    const mail = magicLinkEmail(creator.full_name, hubUrl);
    await sendAndLog({ template: "magic_link", to: creator.email, creatorId: creator.id, ...mail });
  }

  return json({ ok: true, message: GENERIC_SENT });
}
