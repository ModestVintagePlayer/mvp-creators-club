import type { CreatorRow } from "./auth";
import { sql, sqlOne } from "./db";
import { createShopifyDiscountCode, deactivateShopifyDiscountCode, shopifyConfigured } from "./shopify";

export const REFERRAL_STORE_ORIGIN = "https://www.modestvintageplayer.com";

export type DiscountStatus = "active" | "pending" | "mock";

export function referralLink(code: string): string {
  return `${REFERRAL_STORE_ORIGIN}/discount/${encodeURIComponent(code)}`;
}

export function normalizeDiscountCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
}

export function preferredDiscountCode(creator: Pick<CreatorRow, "full_name" | "handle">): string {
  const handle = normalizeDiscountCode((creator.handle || "").replace(/^@/, ""));
  const first = normalizeDiscountCode((creator.full_name || "").trim().split(/\s+/)[0] || "");
  const base = handle || first || "MVP";
  const withSuffix = base.endsWith("10") ? base : `${base}10`;
  return withSuffix.slice(0, 20);
}

export function isApprovedStage(stage: string): boolean {
  return stage === "s1" || stage === "s2" || stage === "paid";
}

async function codeTaken(code: string, creatorId: string): Promise<boolean> {
  const row = await sqlOne<{ id: string }>(
    "select id from creators where discount_code = $1 and id <> $2",
    [code, creatorId],
  );
  return Boolean(row);
}

export async function allocateDiscountCode(creator: CreatorRow, requested?: string): Promise<string> {
  const preferred = normalizeDiscountCode(requested || "") || preferredDiscountCode(creator);
  if (preferred.length < 3) throw new Error("Discount codes must be at least 3 letters or numbers.");
  if (!(await codeTaken(preferred, creator.id))) return preferred;
  for (let n = 2; n < 100; n += 1) {
    const suffix = String(n);
    const candidate = `${preferred.slice(0, Math.max(3, 20 - suffix.length))}${suffix}`;
    if (!(await codeTaken(candidate, creator.id))) return candidate;
  }
  throw new Error("Could not allocate a unique discount code.");
}

export async function ensureCreatorDiscount(creatorId: string, requested?: string): Promise<CreatorRow> {
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [creatorId]);
  if (!creator) throw new Error("Creator not found");
  if (!isApprovedStage(creator.stage)) throw new Error("Discount codes are for approved creators.");

  const nextCode = requested
    ? await allocateDiscountCode(creator, requested)
    : creator.discount_code || (await allocateDiscountCode(creator));

  if (creator.discount_code === nextCode && creator.discount_status === "active" && creator.shopify_discount_id) {
    return creator;
  }
  if (creator.discount_code === nextCode && creator.discount_status === "mock" && !shopifyConfigured()) {
    return creator;
  }

  if (creator.shopify_discount_id && creator.discount_code && creator.discount_code !== nextCode) {
    await deactivateShopifyDiscountCode(creator.shopify_discount_id).catch(() => undefined);
  }

  let status: DiscountStatus = "mock";
  let shopifyId: string | null = creator.discount_code === nextCode ? creator.shopify_discount_id : null;

  if (shopifyConfigured()) {
    try {
      const created = await createShopifyDiscountCode({
        code: nextCode,
        title: `MVP Creators Club 10% · ${creator.full_name}`,
      });
      shopifyId = created.id;
      status = "active";
    } catch {
      status = "pending";
      shopifyId = null;
    }
  }

  await sql(
    `update creators
     set discount_code = $2,
         discount_status = $3,
         shopify_discount_id = $4,
         collabs_code = $2,
         updated_at = now()
     where id = $1`,
    [creator.id, nextCode, status, shopifyId],
  );
  return (await sqlOne<CreatorRow>("select * from creators where id = $1", [creator.id]))!;
}

export async function backfillApprovedDiscounts(): Promise<void> {
  const rows = await sql<{ id: string }>(
    `select id from creators
     where stage in ('s1', 's2', 'paid')
       and (discount_code is null or discount_code = '')`,
  );
  for (const row of rows) {
    await ensureCreatorDiscount(row.id).catch(() => undefined);
  }
}
