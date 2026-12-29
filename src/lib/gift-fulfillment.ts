export type TrackingEntry = {
  company: string | null;
  number: string | null;
  url: string | null;
};

export type StoredFulfillment = {
  id: string;
  status: string;
  displayStatus: string;
  createdAt: string | null;
  inTransitAt: string | null;
  estimatedDeliveryAt: string | null;
  deliveredAt: string | null;
  tracking: TrackingEntry[];
};

export type ShopifyFulfillmentInput = {
  id?: string | null;
  status?: string | null;
  displayStatus?: string | null;
  createdAt?: string | null;
  inTransitAt?: string | null;
  estimatedDeliveryAt?: string | null;
  deliveredAt?: string | null;
  trackingInfo?: { company?: string | null; number?: string | null; url?: string | null }[] | null;
};

export type ShopifyGiftOrderInput = {
  displayFulfillmentStatus?: string | null;
  cancelledAt?: string | null;
  fulfillments?: ShopifyFulfillmentInput[] | null;
};

export type GiftOrderSnapshot = {
  status: string;
  shipped_at?: string | null;
  delivered_at?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
};

export type GiftSyncPlan = {
  fulfillments: StoredFulfillment[];
  trackingNumber: string | null;
  trackingUrl: string | null;
  cancel: boolean;
  ship: boolean;
  deliver: boolean;
  shippedAt: string | null;
  deliveredAt: string | null;
  sendDispatchEmail: boolean;
  sendDeliveredEmail: boolean;
};

const OPEN_SYNC_STATUSES = new Set(["placed", "shipped"]);

export function httpsTrackingUrl(value: string | null | undefined): string | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function activeFulfillments(input: ShopifyGiftOrderInput | null | undefined): StoredFulfillment[] {
  return (input?.fulfillments || [])
    .filter((item) => {
      const status = (item.status || "").toUpperCase();
      return status !== "CANCELLED" && status !== "FAILURE" && status !== "ERROR";
    })
    .map((item) => ({
      id: item.id || "",
      status: item.status || "",
      displayStatus: item.displayStatus || "",
      createdAt: item.createdAt || null,
      inTransitAt: item.inTransitAt || null,
      estimatedDeliveryAt: item.estimatedDeliveryAt || null,
      deliveredAt: item.deliveredAt || null,
      tracking: (item.trackingInfo || []).map((entry) => ({
        company: entry.company?.trim() || null,
        number: entry.number?.trim() || null,
        url: httpsTrackingUrl(entry.url),
      })),
    }));
}

export function fulfillmentDelivered(item: StoredFulfillment): boolean {
  return (item.displayStatus || "").toUpperCase() === "DELIVERED" || Boolean(item.deliveredAt);
}

export function shipmentLabel(item: StoredFulfillment): string {
  const status = (item.displayStatus || "").toUpperCase();
  if (fulfillmentDelivered(item)) return "Delivered";
  if (status === "OUT_FOR_DELIVERY") return "Out for delivery";
  if (status === "IN_TRANSIT") return "In transit";
  if (status === "NOT_DELIVERED" || status === "FAILURE" || status === "ATTEMPTED_DELIVERY") return "Delivery issue";
  if (item.tracking.some((entry) => entry.number || entry.url) || status) return "Shipped";
  return "Preparing";
}

export function orderProgressLabel(status: string, fulfillments: StoredFulfillment[]): string {
  if (status === "delivered") return "Delivered";
  if (status === "cancelled") return "Cancelled";
  if (fulfillments.some((item) => shipmentLabel(item) === "Delivery issue")) return "Delivery issue";
  if (fulfillments.some((item) => shipmentLabel(item) === "Out for delivery")) return "Out for delivery";
  if (fulfillments.some((item) => shipmentLabel(item) === "In transit")) return "In transit";
  if (status === "shipped" || fulfillments.length > 0) return "Shipped";
  if (status === "placed") return "Preparing";
  return status;
}

function firstTracking(fulfillments: StoredFulfillment[]): { number: string | null; url: string | null; company: string | null } {
  for (const fulfillment of fulfillments) {
    for (const entry of fulfillment.tracking) {
      if (entry.number || entry.url) return entry;
    }
  }
  return { number: null, url: null, company: null };
}

function earliest(values: Array<string | null | undefined>): string | null {
  const times = values.filter((value): value is string => Boolean(value)).sort();
  return times[0] || null;
}

function latest(values: Array<string | null | undefined>): string | null {
  const times = values.filter((value): value is string => Boolean(value)).sort();
  return times.at(-1) || null;
}

export function planGiftFulfillmentUpdate(order: GiftOrderSnapshot, shopify: ShopifyGiftOrderInput): GiftSyncPlan {
  const fulfillments = activeFulfillments(shopify);
  const tracking = firstTracking(fulfillments);
  const open = OPEN_SYNC_STATUSES.has(order.status);
  const cancelled = Boolean(shopify.cancelledAt) && open;
  const allDelivered =
    (shopify.displayFulfillmentStatus || "").toUpperCase() === "FULFILLED" &&
    fulfillments.length > 0 &&
    fulfillments.every(fulfillmentDelivered);
  const canAdvance = order.status === "placed" || order.status === "shipped";
  const deliver = canAdvance && allDelivered && !cancelled;
  const ship = order.status === "placed" && fulfillments.length > 0 && !cancelled && !deliver;
  return {
    fulfillments,
    trackingNumber: tracking.number || order.tracking_number || null,
    trackingUrl: tracking.url || httpsTrackingUrl(order.tracking_url) || null,
    cancel: cancelled,
    ship,
    deliver,
    shippedAt: earliest(fulfillments.map((item) => item.createdAt || item.inTransitAt)) || order.shipped_at || null,
    deliveredAt: latest(fulfillments.map((item) => item.deliveredAt)) || order.delivered_at || null,
    sendDispatchEmail: ship,
    sendDeliveredEmail: deliver,
  };
}

export function shouldPollGiftOrder(order: { status: string; shopify_order_id?: string | null; shipped_at?: string | null }, now = Date.now()): boolean {
  if (!order.shopify_order_id || !OPEN_SYNC_STATUSES.has(order.status)) return false;
  if (order.status === "shipped" && order.shipped_at) {
    const shipped = Date.parse(order.shipped_at);
    if (Number.isFinite(shipped) && now - shipped > 45 * 24 * 60 * 60 * 1000) return false;
  }
  return true;
}
