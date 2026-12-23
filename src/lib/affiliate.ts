import { createHmac, timingSafeEqual } from "node:crypto";
import type { CreatorRow } from "./auth";
import { sql, sqlOne } from "./db";
import { newId } from "./ids";
import {
  fetchRecentShopifyOrders,
  fetchShopifyOrder,
  shopifyConfigured,
  type ShopifyOrderSnapshot,
} from "./shopify";

export const COMMISSION_RATE = 0.15;
export const HOLD_DAYS = 30;

export type AffiliateOrderRow = {
  id: string;
  creator_id: string;
  shopify_order_id: string;
  order_name: string;
  order_created_at: string;
  discount_code: string | null;
  attribution: string;
  currency: string;
  gross_subtotal_cents: number;
  net_subtotal_cents: number;
  commission_cents: number;
  status: string;
  financial_status: string | null;
  cancelled: boolean;
  payout_id: string | null;
  paid_at: string | null;
};

export type NormalizedOrder = {
  shopifyOrderId: string;
  orderName: string;
  createdAt: string;
  cancelled: boolean;
  email: string | null;
  tags: string[];
  discountCodes: string[];
  landingSite: string | null;
  noteAttributes: { name: string; value: string }[];
  financialStatus: string | null;
  taxesIncluded: boolean;
  currentSubtotal: number;
  currentTax: number;
  currency: string;
  fullyRefunded: boolean;
};

export function moneyToCents(value: string | number | null | undefined): number {
  const amount = typeof value === "number" ? value : Number(value || 0);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function commissionCents(netSubtotalCents: number): number {
  return Math.round(Math.max(0, netSubtotalCents) * COMMISSION_RATE);
}

export function netProductSubtotalCents(order: Pick<NormalizedOrder, "currentSubtotal" | "currentTax" | "taxesIncluded">): number {
  const subtotal = moneyToCents(order.currentSubtotal);
  const tax = moneyToCents(order.currentTax);
  const net = order.taxesIncluded ? subtotal - tax : subtotal;
  return Math.max(0, net);
}

export function webhookSecretConfigured(): boolean {
  return Boolean(process.env.SHOPIFY_WEBHOOK_SECRET?.trim());
}

export function verifyShopifyHmac(rawBody: string, header: string | null, secret: string): boolean {
  if (!secret || !header) return false;
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
  const expected = Buffer.from(digest, "utf8");
  const actual = Buffer.from(header, "utf8");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function productionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || process.env.RENDER === "true" || Boolean(process.env.CURSOR_APP_ID?.trim());
}

function normalizeCode(value: string): string {
  return value.trim().toUpperCase();
}

function codesFromLanding(landing: string | null): string[] {
  if (!landing) return [];
  const found: string[] = [];
  try {
    const url = new URL(landing, "https://www.modestvintageplayer.com");
    const ref = url.searchParams.get("ref");
    if (ref) found.push(normalizeCode(ref));
    const discount = url.pathname.match(/\/discount\/([^/?#]+)/i);
    if (discount?.[1]) found.push(normalizeCode(decodeURIComponent(discount[1])));
  } catch {
    const ref = landing.match(/[?&]ref=([^&#]+)/i);
    if (ref?.[1]) found.push(normalizeCode(decodeURIComponent(ref[1])));
    const discount = landing.match(/\/discount\/([^/?#]+)/i);
    if (discount?.[1]) found.push(normalizeCode(decodeURIComponent(discount[1])));
  }
  return found;
}

function codesFromNotes(attrs: { name: string; value: string }[]): string[] {
  const keys = new Set(["ref", "referral", "discount", "discount_code", "discount-code"]);
  return attrs
    .filter((attr) => keys.has(attr.name.trim().toLowerCase()))
    .map((attr) => normalizeCode(attr.value))
    .filter(Boolean);
}

export function attributionForOrder(
  order: NormalizedOrder,
  creators: Pick<CreatorRow, "id" | "email" | "discount_code" | "stage">[],
): { creatorId: string; code: string; attribution: string } | null {
  if (order.tags.some((tag) => /mvp-ambassador-gift|stage-gift/i.test(tag))) return null;

  const byCode = new Map<string, Pick<CreatorRow, "id" | "email" | "discount_code" | "stage">>();
  for (const creator of creators) {
    if (!creator.discount_code) continue;
    if (creator.stage === "pending" || creator.stage === "declined") continue;
    byCode.set(normalizeCode(creator.discount_code), creator);
  }

  const discountHit = order.discountCodes.map(normalizeCode).find((code) => byCode.has(code));
  if (discountHit) {
    const creator = byCode.get(discountHit)!;
    if (order.email && order.email.trim().toLowerCase() === creator.email.trim().toLowerCase()) return null;
    return { creatorId: creator.id, code: discountHit, attribution: "discount_code" };
  }

  const landingHit = codesFromLanding(order.landingSite).find((code) => byCode.has(code));
  if (landingHit) {
    const creator = byCode.get(landingHit)!;
    if (order.email && order.email.trim().toLowerCase() === creator.email.trim().toLowerCase()) return null;
    return { creatorId: creator.id, code: landingHit, attribution: "referral_link" };
  }

  const noteHit = codesFromNotes(order.noteAttributes).find((code) => byCode.has(code));
  if (noteHit) {
    const creator = byCode.get(noteHit)!;
    if (order.email && order.email.trim().toLowerCase() === creator.email.trim().toLowerCase()) return null;
    return { creatorId: creator.id, code: noteHit, attribution: "note_attribute" };
  }

  return null;
}

export function commissionStatus(order: NormalizedOrder, createdAt: Date, now = new Date()): "pending" | "approved" | "voided" {
  if (order.cancelled || order.fullyRefunded) return "voided";
  const financial = (order.financialStatus || "").toLowerCase();
  if (financial === "voided" || financial === "refunded") return "voided";
  const ageMs = now.getTime() - createdAt.getTime();
  if (ageMs >= HOLD_DAYS * 24 * 60 * 60 * 1000) return "approved";
  return "pending";
}

export function normalizeRestOrder(payload: Record<string, unknown>): NormalizedOrder {
  const discountCodes = Array.isArray(payload.discount_codes)
    ? payload.discount_codes
        .map((item) => (item && typeof item === "object" ? String((item as { code?: string }).code || "") : String(item || "")))
        .filter(Boolean)
    : [];
  const noteAttributes = Array.isArray(payload.note_attributes)
    ? payload.note_attributes
        .map((item) => {
          const row = item as { name?: string; value?: string };
          return { name: String(row?.name || ""), value: String(row?.value || "") };
        })
        .filter((item) => item.name)
    : [];
  const tags = String(payload.tags || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const financial = String(payload.financial_status || "");
  const refunds = Array.isArray(payload.refunds) ? payload.refunds : [];
  const currentSubtotal = Number(payload.current_subtotal_price ?? payload.subtotal_price ?? 0);
  return {
    shopifyOrderId: String(payload.admin_graphql_api_id || payload.id || ""),
    orderName: String(payload.name || payload.order_number || ""),
    createdAt: String(payload.created_at || new Date().toISOString()),
    cancelled: Boolean(payload.cancelled_at),
    email: typeof payload.email === "string" ? payload.email : null,
    tags,
    discountCodes,
    landingSite: typeof payload.landing_site === "string" ? payload.landing_site : null,
    noteAttributes,
    financialStatus: financial || null,
    taxesIncluded: payload.taxes_included === true,
    currentSubtotal,
    currentTax: Number(payload.current_total_tax ?? payload.total_tax ?? 0),
    currency: String(payload.currency || payload.presentment_currency || "USD"),
    fullyRefunded: financial.toLowerCase() === "refunded" || (refunds.length > 0 && currentSubtotal <= 0),
  };
}

export function normalizeGraphqlOrder(order: ShopifyOrderSnapshot): NormalizedOrder {
  const financial = order.financialStatus || "";
  return {
    shopifyOrderId: order.id,
    orderName: order.name,
    createdAt: order.createdAt,
    cancelled: Boolean(order.cancelledAt),
    email: order.email,
    tags: order.tags,
    discountCodes: order.discountCodes,
    landingSite: order.landingPageUrl,
    noteAttributes: order.customAttributes.map((attr) => ({ name: attr.key, value: attr.value || "" })),
    financialStatus: financial || null,
    taxesIncluded: order.taxesIncluded,
    currentSubtotal: Number(order.currentSubtotal || 0),
    currentTax: Number(order.currentTax || 0),
    currency: order.currency || "USD",
    fullyRefunded: financial.toLowerCase() === "refunded",
  };
}

async function approvedCreators(): Promise<CreatorRow[]> {
  return sql<CreatorRow>(
    "select * from creators where stage in ('s1', 's2', 'paid') and discount_code is not null",
  );
}

export async function promoteMatureCommissions(now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - HOLD_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await sql(
    `update affiliate_orders
     set status = 'approved', updated_at = now()
     where status = 'pending'
       and cancelled = false
       and order_created_at <= $1`,
    [cutoff],
  );
}

export async function ingestNormalizedOrder(order: NormalizedOrder): Promise<AffiliateOrderRow | null> {
  if (!order.shopifyOrderId) return null;
  const creators = await approvedCreators();
  const match = attributionForOrder(order, creators);
  const existing = await sqlOne<AffiliateOrderRow>(
    "select * from affiliate_orders where shopify_order_id = $1",
    [order.shopifyOrderId],
  );

  if (!match) {
    if (existing && existing.status !== "paid") {
      await sql(
        `update affiliate_orders
         set status = 'voided', cancelled = $2, net_subtotal_cents = 0, commission_cents = 0, updated_at = now()
         where id = $1 and status <> 'paid'`,
        [existing.id, order.cancelled],
      );
    }
    return existing;
  }

  const net = netProductSubtotalCents(order);
  const commission = commissionCents(net);
  const createdAt = new Date(order.createdAt);
  let status = commissionStatus(order, createdAt);
  if (net <= 0 || commission <= 0) status = "voided";

  if (existing) {
    const nextStatus = existing.status === "paid" && status !== "voided" ? "paid" : status;
    const nextCommission = status === "voided" && existing.status !== "paid" ? 0 : existing.status === "paid" && status === "voided" ? existing.commission_cents : commission;
    await sql(
      `update affiliate_orders
       set creator_id = $2,
           order_name = $3,
           order_created_at = $4,
           discount_code = $5,
           attribution = $6,
           currency = $7,
           gross_subtotal_cents = $8,
           net_subtotal_cents = $9,
           commission_cents = $10,
           status = $11,
           financial_status = $12,
           cancelled = $13,
           updated_at = now()
       where id = $1`,
      [
        existing.id,
        match.creatorId,
        order.orderName || existing.order_name,
        createdAt.toISOString(),
        match.code,
        match.attribution,
        order.currency || "USD",
        moneyToCents(order.currentSubtotal),
        existing.status === "paid" && status === "voided" ? existing.net_subtotal_cents : net,
        nextCommission,
        existing.status === "paid" && status === "voided" ? "paid" : nextStatus,
        order.financialStatus,
        order.cancelled,
      ],
    );
    if (existing.status === "paid" && status === "voided") {
      await sql(
        `update affiliate_orders
         set financial_status = $2, cancelled = $3, updated_at = now()
         where id = $1`,
        [existing.id, "refunded_after_payout", order.cancelled],
      );
    }
    return sqlOne<AffiliateOrderRow>("select * from affiliate_orders where id = $1", [existing.id]);
  }

  const id = newId("aff");
  await sql(
    `insert into affiliate_orders (
      id, creator_id, shopify_order_id, order_name, order_created_at, discount_code, attribution,
      currency, gross_subtotal_cents, net_subtotal_cents, commission_cents, status, financial_status, cancelled
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      id,
      match.creatorId,
      order.shopifyOrderId,
      order.orderName || order.shopifyOrderId,
      createdAt.toISOString(),
      match.code,
      match.attribution,
      order.currency || "USD",
      moneyToCents(order.currentSubtotal),
      status === "voided" ? 0 : net,
      status === "voided" ? 0 : commission,
      status,
      order.financialStatus,
      order.cancelled,
    ],
  );
  await promoteMatureCommissions();
  return sqlOne<AffiliateOrderRow>("select * from affiliate_orders where id = $1", [id]);
}

export async function ingestRestOrder(payload: Record<string, unknown>): Promise<AffiliateOrderRow | null> {
  return ingestNormalizedOrder(normalizeRestOrder(payload));
}

export async function ingestRefundPayload(payload: Record<string, unknown>): Promise<void> {
  const orderId = String(payload.order_id || payload.admin_graphql_api_id || "");
  if (!orderId) return;
  if (shopifyConfigured()) {
    const live = await fetchShopifyOrder(orderId);
    if (live) {
      await ingestNormalizedOrder(normalizeGraphqlOrder(live));
      return;
    }
  }
  const existing = await sqlOne<AffiliateOrderRow>(
    "select * from affiliate_orders where shopify_order_id = $1 or shopify_order_id = $2",
    [orderId, `gid://shopify/Order/${orderId}`],
  );
  if (!existing || existing.status === "paid") return;
  const refundLines = Array.isArray(payload.refund_line_items) ? payload.refund_line_items : [];
  const refunded = refundLines.reduce((sum, item) => {
    const row = item as { subtotal?: string | number };
    return sum + moneyToCents(row.subtotal || 0);
  }, 0);
  const nextNet = Math.max(0, existing.net_subtotal_cents - refunded);
  const nextCommission = commissionCents(nextNet);
  await sql(
    `update affiliate_orders
     set net_subtotal_cents = $2,
         commission_cents = $3,
         status = $4,
         financial_status = $5,
         updated_at = now()
     where id = $1 and status <> 'paid'`,
    [existing.id, nextNet, nextCommission, nextNet <= 0 ? "voided" : existing.status === "approved" ? "approved" : "pending", nextNet <= 0 ? "refunded" : "partially_refunded"],
  );
}

export async function syncShopifyOrders(): Promise<{ scanned: number; attributed: number; mode: "shopify" | "mock" }> {
  await promoteMatureCommissions();
  if (!shopifyConfigured()) {
    return { scanned: 0, attributed: 0, mode: "mock" };
  }
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const orders = await fetchRecentShopifyOrders(since);
  let attributed = 0;
  for (const order of orders) {
    const row = await ingestNormalizedOrder(normalizeGraphqlOrder(order));
    if (row && row.status !== "voided") attributed += 1;
  }
  return { scanned: orders.length, attributed, mode: "shopify" };
}

export async function rememberWebhook(id: string, topic: string): Promise<boolean> {
  if (!id) return true;
  const existing = await sqlOne<{ id: string }>("select id from shopify_webhook_events where id = $1", [id]);
  if (existing) return false;
  await sql("insert into shopify_webhook_events (id, topic) values ($1, $2)", [id, topic]);
  return true;
}

export async function creatorEarnings(creatorId: string) {
  await promoteMatureCommissions();
  const orders = await sql<AffiliateOrderRow>(
    `select id, creator_id, shopify_order_id, order_name, order_created_at, discount_code, attribution,
            currency, gross_subtotal_cents, net_subtotal_cents, commission_cents, status, financial_status,
            cancelled, payout_id, paid_at
     from affiliate_orders
     where creator_id = $1
     order by order_created_at desc`,
    [creatorId],
  );
  const payouts = await sql<{ id: string; amount_cents: number; paid_at: string; reference_note: string | null; method: string | null }>(
    "select id, amount_cents, paid_at, reference_note, method from payouts where creator_id = $1 order by paid_at desc",
    [creatorId],
  );
  const pending = orders.filter((row) => row.status === "pending").reduce((sum, row) => sum + Number(row.commission_cents), 0);
  const approved = orders.filter((row) => row.status === "approved").reduce((sum, row) => sum + Number(row.commission_cents), 0);
  const paid = payouts.reduce((sum, row) => sum + Number(row.amount_cents), 0);
  return {
    totalOrders: orders.length,
    pendingCents: pending,
    approvedCents: approved,
    paidCents: paid,
    orders: orders.map((row) => ({
      orderName: row.order_name,
      date: row.order_created_at,
      status: row.status,
      commissionCents: Number(row.commission_cents),
      currency: row.currency,
    })),
    payouts,
  };
}
