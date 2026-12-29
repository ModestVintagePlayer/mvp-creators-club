import { sql, sqlOne } from "./db";
import { sendKitDeliveredEmail } from "./creator-mail";
import { kitDispatchedEmail } from "./mail-templates";
import { sendAndLog } from "./email";
import { sportLabelList } from "./catalog";
import { giftLabel } from "./variants";
import {
  planGiftFulfillmentUpdate,
  shouldPollGiftOrder,
  type ShopifyGiftOrderInput,
  type StoredFulfillment,
} from "./gift-fulfillment";
import { fetchGiftOrderFulfillment, shopifyConfigured } from "./shopify";

type GiftSyncRow = {
  id: string;
  creator_id: string;
  stage: string;
  product_title: string;
  variant_title: string | null;
  status: string;
  shopify_order_id: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
};

type SyncRuntime = {
  timer?: ReturnType<typeof setInterval>;
  running?: Promise<void>;
  lastRefreshAt?: number;
};

const runtime: SyncRuntime = ((globalThis as typeof globalThis & { __mvpGiftSync?: SyncRuntime }).__mvpGiftSync ??= {});

export const GIFT_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const REFRESH_THROTTLE_MS = 60 * 1000;

function orderGid(orderId: string): string {
  return orderId.startsWith("gid://") ? orderId : `gid://shopify/Order/${orderId}`;
}

async function loadOpenGiftOrders(): Promise<GiftSyncRow[]> {
  const rows = await sql<GiftSyncRow>(
    `select id, creator_id, stage, product_title, variant_title, status, shopify_order_id, tracking_number, tracking_url, shipped_at, delivered_at
     from gift_orders
     where shopify_order_id is not null and status in ('placed', 'shipped')`,
  );
  return rows.filter((row) => shouldPollGiftOrder(row));
}

async function applyGiftSync(order: GiftSyncRow, shopify: ShopifyGiftOrderInput, origin: string): Promise<void> {
  const plan = planGiftFulfillmentUpdate(order, shopify);
  await sql(
    `update gift_orders
     set fulfillments_json = $2::jsonb,
         tracking_number = coalesce($3, tracking_number),
         tracking_url = coalesce($4, tracking_url),
         fulfillment_synced_at = now()
     where id = $1 and status in ('placed', 'shipped', 'delivered')`,
    [order.id, JSON.stringify(plan.fulfillments), plan.trackingNumber, plan.trackingUrl],
  );

  if (plan.cancel) {
    await sql(
      `update gift_orders set status = 'cancelled'
       where id = $1 and status in ('placed', 'shipped')`,
      [order.id],
    );
    return;
  }

  if (plan.deliver) {
    const delivered = await sqlOne<{ id: string }>(
      `update gift_orders
       set status = 'delivered',
           delivered_at = coalesce($2::timestamptz, delivered_at, now()),
           shipped_at = coalesce(shipped_at, $3::timestamptz, now())
       where id = $1 and status in ('placed', 'shipped')
       returning id`,
      [order.id, plan.deliveredAt, plan.shippedAt],
    );
    if (delivered && plan.sendDeliveredEmail) {
      await sendKitDeliveredEmail(order.id, origin).catch(() => undefined);
    }
    return;
  }

  if (plan.ship) {
    const shipped = await sqlOne<{ id: string }>(
      `update gift_orders
       set status = 'shipped', shipped_at = coalesce($2::timestamptz, now())
       where id = $1 and status = 'placed'
       returning id`,
      [order.id, plan.shippedAt],
    );
    if (shipped && plan.sendDispatchEmail) {
      await sendDispatchEmail(order, plan.fulfillments, origin).catch(() => undefined);
    }
  }
}

async function sendDispatchEmail(order: GiftSyncRow, fulfillments: StoredFulfillment[], origin: string): Promise<void> {
  const creator = await sqlOne<{ email: string; full_name: string; sports: string[] }>(
    "select email, full_name, sports from creators where id = $1",
    [order.creator_id],
  );
  if (!creator) return;
  const seen = new Set<string>();
  const trackingItems = fulfillments.flatMap((item) => item.tracking).flatMap((entry) => {
    if (!entry.number && !entry.url) return [];
    const key = `${entry.number || ""}|${entry.url || ""}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{
      label: entry.number
        ? `Tracking: ${entry.company ? `${entry.company} ` : ""}${entry.number}`
        : "Tracking link",
      url: entry.url,
    }];
  });
  const mail = kitDispatchedEmail(
    creator.full_name,
    giftLabel(order.product_title, order.variant_title),
    trackingItems[0]?.label || "Tracking will follow from the warehouse.",
    sportLabelList(creator.sports || []),
    origin,
    order.stage === "s2" ? "s2" : "s1",
    trackingItems[0]?.url || null,
    trackingItems.length ? trackingItems : undefined,
  );
  await sendAndLog({ template: "kit_dispatched", to: creator.email, creatorId: order.creator_id, ...mail });
}

export async function syncGiftOrderFulfillment(orderId: string, origin = ""): Promise<void> {
  if (!shopifyConfigured()) return;
  const order = await sqlOne<GiftSyncRow>(
    `select id, creator_id, stage, product_title, variant_title, status, shopify_order_id, tracking_number, tracking_url, shipped_at, delivered_at
     from gift_orders where id = $1`,
    [orderId],
  );
  if (!order || !shouldPollGiftOrder(order)) return;
  const shopify = await fetchGiftOrderFulfillment(orderGid(order.shopify_order_id || ""));
  if (!shopify) return;
  await applyGiftSync(order, shopify, origin);
}

export async function syncOpenGiftFulfillments(origin = ""): Promise<{ scanned: number }> {
  if (runtime.running) {
    await runtime.running;
    return { scanned: 0 };
  }
  runtime.running = (async () => {
    if (!shopifyConfigured()) return;
    const orders = await loadOpenGiftOrders();
    for (const order of orders) {
      try {
        const shopify = await fetchGiftOrderFulfillment(orderGid(order.shopify_order_id || ""));
        if (shopify) await applyGiftSync(order, shopify, origin);
      } catch (error) {
        console.error("Gift fulfillment sync failed:", error instanceof Error ? error.message : error);
      }
    }
  })().finally(() => {
    runtime.running = undefined;
  });
  await runtime.running;
  const remaining = await loadOpenGiftOrders();
  return { scanned: remaining.length };
}

export function refreshGiftFulfillmentsSoon(origin = ""): void {
  const now = Date.now();
  if (runtime.lastRefreshAt && now - runtime.lastRefreshAt < REFRESH_THROTTLE_MS) return;
  runtime.lastRefreshAt = now;
  void syncOpenGiftFulfillments(origin).catch(() => undefined);
}

export function startGiftFulfillmentSync(): void {
  if (runtime.timer) return;
  runtime.timer = setInterval(() => {
    void syncOpenGiftFulfillments(process.env.PUBLIC_BASE_URL || process.env.APP_PUBLIC_URL || "").catch(() => undefined);
  }, GIFT_SYNC_INTERVAL_MS);
  runtime.timer.unref?.();
}

export async function syncGiftOrderFromWebhook(payload: Record<string, unknown>, origin = ""): Promise<void> {
  const gid = typeof payload.admin_graphql_api_id === "string" ? payload.admin_graphql_api_id : "";
  const numeric = payload.id != null ? String(payload.id) : "";
  const name = typeof payload.name === "string" ? payload.name : "";
  const order = await sqlOne<{ id: string }>(
    `select id from gift_orders
     where (shopify_order_id is not null and (shopify_order_id = $1 or shopify_order_id = $2))
        or (shopify_order_ref is not null and shopify_order_ref = $3)
     limit 1`,
    [gid || (numeric ? `gid://shopify/Order/${numeric}` : ""), numeric ? `gid://shopify/Order/${numeric}` : gid, name],
  );
  if (!order) return;
  await syncGiftOrderFulfillment(order.id, origin);
}
