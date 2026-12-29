import { NextResponse } from "next/server";
import { clearCookie, consumeAdminMagicLink, createSession, currentAdmin, destroySession, sessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  const email = token ? await consumeAdminMagicLink(token) : null;
  if (!email) {
    if (await currentAdmin()) return redirectTo("/admin");
    return redirectTo("/admin?expired=1");
  }

  await destroySession("creator");
  const session = await createSession("admin");
  const response = redirectTo("/admin");
  response.headers.append("set-cookie", sessionCookie("admin", session));
  response.headers.append("set-cookie", clearCookie("creator"));
  return response;
}
