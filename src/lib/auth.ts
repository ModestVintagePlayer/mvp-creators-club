import { cookies } from "next/headers";
import { isAdminEmail } from "./admin-emails";
import { rawSql, sql, sqlOne } from "./db";
import { newId, randomToken, safeEqual, sha256 } from "./ids";

const CREATOR_COOKIE = "mvp_creator";
const ADMIN_COOKIE = "mvp_admin";
const SESSION_DAYS = 14;

export type CreatorRow = {
  id: string;
  email: string;
  full_name: string;
  sports: string[];
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  content_links: string | null;
  notes: string | null;
  glove_size: string | null;
  glove_weight: string | null;
  glove_hand: string | null;
  address_line: string | null;
  city: string | null;
  region: string | null;
  postcode: string | null;
  country: string;
  stage: string;
  stage1_product_id: string | null;
  stage1_product_title: string | null;
  stage1_variant_id: string | null;
  stage1_variant_title: string | null;
  stage1_variant_options: string | null;
  stage1_shopify_variant_id: string | null;
  stage1_bag_json: string | null;
  terms_accepted_at: string | null;
  collabs_invited_at: string | null;
  collabs_code: string | null;
  discount_code: string | null;
  discount_status: string | null;
  shopify_discount_id: string | null;
  payout_method: string | null;
  payout_email: string | null;
  next_steps_open: boolean | null;
  stage2_product_id: string | null;
  stage2_product_title: string | null;
  paid_duration_months: number | null;
  paid_retainer_terms: string | null;
  handle: string | null;
  location_label: string | null;
  created_at: string;
  approved_at: string | null;
};

export async function getAdminAccessKey(): Promise<{ key: string | null; localPreview: boolean; missing: boolean }> {
  const envKey = process.env.ADMIN_ACCESS_KEY?.trim() ?? "";
  if (envKey) return { key: envKey, localPreview: false, missing: false };
  return { key: null, localPreview: false, missing: true };
}

export async function createSession(kind: "creator" | "admin", creatorId?: string): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await sql(
    "insert into sessions (id, kind, creator_id, token_hash, expires_at) values ($1, $2, $3, $4, $5)",
    [newId("ses"), kind, creatorId ?? null, sha256(token), expires],
  );
  return token;
}

export function sessionCookie(kind: "creator" | "admin", token: string): string {
  const name = kind === "creator" ? CREATOR_COOKIE : ADMIN_COOKIE;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}

export function clearCookie(kind: "creator" | "admin"): string {
  const name = kind === "creator" ? CREATOR_COOKIE : ADMIN_COOKIE;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

async function readCookie(name: string): Promise<string | null> {
  const jar = await cookies();
  return jar.get(name)?.value ?? null;
}

export async function currentCreator(): Promise<CreatorRow | null> {
  const token = await readCookie(CREATOR_COOKIE);
  if (!token) return null;
  const session = await sqlOne<{ creator_id: string }>(
    `select creator_id from sessions
     where kind = 'creator' and token_hash = $1 and expires_at > now()`,
    [sha256(token)],
  );
  if (!session?.creator_id) return null;
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [session.creator_id]);
  if (!creator || isAdminEmail(creator.email)) return null;
  return creator;
}

export async function currentAdmin(): Promise<boolean> {
  const token = await readCookie(ADMIN_COOKIE);
  if (!token) return false;
  const session = await sqlOne<{ id: string }>(
    `select id from sessions where kind = 'admin' and token_hash = $1 and expires_at > now()`,
    [sha256(token)],
  );
  return Boolean(session);
}

export async function adminAuthorized(request: Request): Promise<boolean> {
  const header = request.headers.get("authorization");
  const xKey = request.headers.get("x-admin-key");
  if (header != null || xKey != null) {
    const access = await getAdminAccessKey();
    if (!access.key) return false;
    const bearer = (header || "").toLowerCase().startsWith("bearer ") ? (header || "").slice(7).trim() : "";
    const provided = bearer || (xKey || "").trim();
    return Boolean(provided) && verifyAdminKey(provided, access.key);
  }
  return currentAdmin();
}

export async function destroySession(kind: "creator" | "admin"): Promise<void> {
  const token = await readCookie(kind === "creator" ? CREATOR_COOKIE : ADMIN_COOKIE);
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [sha256(token)]);
}

export async function issueMagicLink(creatorId: string): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await sql(
    "insert into magic_links (id, creator_id, token_hash, expires_at) values ($1, $2, $3, $4)",
    [newId("mag"), creatorId, sha256(token), expires],
  );
  return token;
}

export async function consumeMagicLink(token: string): Promise<CreatorRow | null> {
  const row = await sqlOne<{ id: string; creator_id: string }>(
    `select id, creator_id from magic_links
     where token_hash = $1 and used_at is null and expires_at > now()`,
    [sha256(token)],
  );
  if (!row) return null;
  const claimed = await sqlOne<{ id: string }>(
    "update magic_links set used_at = now() where id = $1 and used_at is null returning id",
    [row.id],
  );
  if (!claimed) return null;
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [row.creator_id]);
  if (!creator || creator.stage === "pending" || creator.stage === "declined" || isAdminEmail(creator.email)) return null;
  return creator;
}

export async function issueAdminMagicLink(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!isAdminEmail(normalized)) throw new Error("Admin sign-in is limited to MVP admin emails.");
  const token = randomToken();
  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await sql(
    "insert into admin_magic_links (id, email, token_hash, expires_at) values ($1, $2, $3, $4)",
    [newId("amag"), normalized, sha256(token), expires],
  );
  return token;
}

export async function consumeAdminMagicLink(token: string): Promise<string | null> {
  const row = await sqlOne<{ id: string; email: string }>(
    `select id, email from admin_magic_links
     where token_hash = $1 and used_at is null and expires_at > now()`,
    [sha256(token)],
  );
  if (!row) return null;
  const claimed = await sqlOne<{ id: string }>(
    "update admin_magic_links set used_at = now() where id = $1 and used_at is null returning id",
    [row.id],
  );
  if (!claimed || !isAdminEmail(row.email)) return null;
  return row.email.trim().toLowerCase();
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim());
}

export function verifyAdminKey(provided: string, expected: string): boolean {
  return safeEqual(sha256(provided), sha256(expected));
}

export async function ensureSchemaHint(): Promise<void> {
  await rawSql("select 1");
}
