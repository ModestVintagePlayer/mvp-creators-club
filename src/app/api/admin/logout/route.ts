import { clearCookie, destroySession } from "@/lib/auth";
import { assertSameOrigin, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  await destroySession("admin");
  const response = json({ ok: true });
  response.headers.append("set-cookie", clearCookie("admin"));
  return response;
}
