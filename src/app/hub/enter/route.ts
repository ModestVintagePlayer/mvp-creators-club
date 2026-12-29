import { NextResponse } from "next/server";
import { consumeMagicLink, createSession, currentCreator, sessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  const creator = token ? await consumeMagicLink(token) : null;
  if (!creator) {
    if (await currentCreator()) return redirectTo("/hub");
    return redirectTo("/hub?error=link");
  }
  const session = await createSession("creator", creator.id);
  const response = redirectTo("/hub");
  response.headers.append("set-cookie", sessionCookie("creator", session));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.headers.append("set-cookie", `mvp_hub_preview=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  return response;
}
