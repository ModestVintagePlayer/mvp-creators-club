import { isAdminEmail } from "@/lib/admin-emails";
import { createSession, currentAdmin, sessionCookie, type CreatorRow } from "@/lib/auth";
import { sqlOne } from "@/lib/db";
import { assertSameOrigin, bad, cleanText, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!(await currentAdmin())) return bad("Admin sign-in required.", 401);

  const body = (await request.json().catch(() => null)) as { creatorId?: string } | null;
  const creatorId = cleanText(body?.creatorId, 80);
  if (!creatorId) return bad("Choose an approved creator to preview.");

  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [creatorId]);
  if (!creator || creator.stage === "pending" || creator.stage === "declined" || isAdminEmail(creator.email)) {
    return bad("Only an approved Creator Hub can be previewed.", 404);
  }

  const session = await createSession("creator", creator.id);
  const response = json({ ok: true, hub: "/hub" });
  response.headers.append("set-cookie", sessionCookie("creator", session));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.headers.append("set-cookie", `mvp_hub_preview=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}`);
  return response;
}
