import { parseApplicationBody, saveApplication } from "@/lib/applications";
import { cleanText, clientIp, json, publicOrigin } from "@/lib/http";
import { takeRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_ORIGINS = new Set([
  "https://www.modestvintageplayer.com",
  "https://modestvintageplayer.com",
  "https://the-modest-vintage-player.myshopify.com",
]);

function corsOrigin(request: Request): string {
  const origin = request.headers.get("origin") || "";
  if (!origin) return "";
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  try {
    if (origin === new URL(request.url).origin) return origin;
  } catch {
    return "";
  }
  return "";
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = corsOrigin(request);
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "access-control-max-age": "86400",
    vary: "Origin",
    "cache-control": "private, no-store",
  };
}

function corsJson(request: Request, data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: corsHeaders(request) });
}

function corsBad(request: Request, message: string, status = 400): NextResponse {
  return corsJson(request, { error: message }, status);
}

function originAllowed(request: Request): boolean {
  const origin = request.headers.get("origin") || "";
  if (!origin) {
    const site = request.headers.get("sec-fetch-site");
    return !site || site === "same-origin" || site === "none";
  }
  return Boolean(corsOrigin(request));
}

async function readApplicationBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request) {
  if (!originAllowed(request)) return corsBad(request, "Cross-site request blocked.", 403);

  const ip = clientIp(request);
  const hour = 60 * 60 * 1000;
  const ipAllowed =
    (await takeRateLimit(`application:ip:${ip}`, 6, hour)) &&
    (await takeRateLimit("application:global", 40, hour));
  if (!ipAllowed) return corsBad(request, "Please wait before sending another application.", 429);

  const body = await readApplicationBody(request);
  if (!body) return corsBad(request, "Please complete the application form.");

  const honeypot = cleanText(body.website, 200);
  if (honeypot) return corsJson(request, { ok: true });

  const parsed = parseApplicationBody(body);
  if ("error" in parsed) return corsBad(request, parsed.error);

  const emailAllowed =
    (await takeRateLimit(`application:email-cooldown:${parsed.email}`, 1, 20_000)) &&
    (await takeRateLimit(`application:email:${parsed.email}`, 3, hour));
  if (!emailAllowed) return corsBad(request, "Please wait a moment before submitting again.", 429);

  const saved = await saveApplication(parsed, { sendEmails: true, origin: publicOrigin(request) });
  if ("error" in saved) return corsBad(request, saved.error);
  return corsJson(request, { ok: true, id: saved.id });
}
