import { createSession, getAdminAccessKey, sessionCookie, verifyAdminKey } from "@/lib/auth";
import { assertSameOrigin, bad, cleanText, clientIp, json } from "@/lib/http";
import { takeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;

  const ip = clientIp(request);
  const quarterHour = 15 * 60 * 1000;
  const allowed =
    (await takeRateLimit(`admin-login:ip:${ip}`, 8, quarterHour)) &&
    (await takeRateLimit("admin-login:global", 30, quarterHour));
  if (!allowed) return bad("Too many sign-in attempts. Please wait and try again.", 429);

  const access = await getAdminAccessKey();
  if (!access.key) return bad("Admin access is not configured yet.", 503);
  const body = (await request.json().catch(() => null)) as { key?: string } | null;
  const key = cleanText(body?.key, 200);
  if (!key || !verifyAdminKey(key, access.key)) return bad("That admin key was not recognised.", 401);
  const session = await createSession("admin");
  const response = json({ ok: true });
  response.headers.append("set-cookie", sessionCookie("admin", session));
  return response;
}
