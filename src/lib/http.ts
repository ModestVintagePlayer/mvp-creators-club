import { isIP } from "node:net";
import { NextResponse } from "next/server";

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function bad(message: string, status = 400): NextResponse {
  return json({ error: message }, status);
}

export function assertSameOrigin(request: Request): NextResponse | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site && site !== "same-origin" && site !== "none") {
    return bad("Cross-site request blocked.", 403);
  }
  const origin = request.headers.get("origin");
  if (!origin) return bad("Cross-site request blocked.", 403);
  return null;
}

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;
  if (value.startsWith("[") && value.includes("]")) {
    value = value.slice(1, value.indexOf("]"));
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(value)) {
    value = value.slice(0, value.lastIndexOf(":"));
  }
  return isIP(value) ? value.toLowerCase() : null;
}

export function clientIp(request: Request): string {
  // Use the right-most X-Forwarded-For hop: a reverse proxy appends the
  // address it observed, while a client can only prepend a spoofed value.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    for (let index = hops.length - 1; index >= 0; index -= 1) {
      const ip = normalizeIp(hops[index]);
      if (ip) return ip;
    }
  }

  const fallback = [
    request.headers.get("x-real-ip"),
    request.headers.get("cf-connecting-ip"),
    request.headers.get("true-client-ip"),
  ];
  for (const candidate of fallback) {
    const ip = normalizeIp(candidate?.split(",").at(-1));
    if (ip) return ip;
  }
  return "unknown";
}

export function publicOrigin(request: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim() || process.env.APP_PUBLIC_URL?.trim();
  if (configured && /^https?:\/\//.test(configured)) return configured.replace(/\/$/, "");
  return new URL(request.url).origin;
}

export function cleanText(value: unknown, max = 500): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanMultiline(value: unknown, max = 4000): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 180;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
