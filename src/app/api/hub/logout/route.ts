import { clearCookie, destroySession } from "@/lib/auth";
import { assertSameOrigin, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  await destroySession("creator");
  const response = json({ ok: true });
  response.headers.append("set-cookie", clearCookie("creator"));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.headers.append("set-cookie", `mvp_hub_preview=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  return response;
}
