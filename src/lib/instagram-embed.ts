import { sql, sqlOne } from "./db";

const EMBED_KEY = "instagram_embed_url";
const TRUSTED_HOSTS = ["behold.so", "snapwidget.com", "instagram.com"];

export function trustedInstagramEmbedUrl(raw: string | null | undefined): string | null {
  const value = raw?.trim() ?? "";
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    const trusted = TRUSTED_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
    if (!trusted) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function readInstagramEmbedUrl(): Promise<string | null> {
  const stored = await sqlOne<{ value: string }>("select value from app_kv where key = $1", [EMBED_KEY]);
  return trustedInstagramEmbedUrl(stored?.value) || trustedInstagramEmbedUrl(process.env.INSTAGRAM_EMBED_URL);
}

export async function saveInstagramEmbedUrl(raw: string): Promise<string | null> {
  const value = raw.trim();
  if (!value) {
    await sql("delete from app_kv where key = $1", [EMBED_KEY]);
    return null;
  }
  const trusted = trustedInstagramEmbedUrl(value);
  if (!trusted) {
    throw new Error("Use an https embed URL from behold.so, snapwidget.com, or instagram.com.");
  }
  await sql(
    `insert into app_kv (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [EMBED_KEY, trusted],
  );
  return trusted;
}
