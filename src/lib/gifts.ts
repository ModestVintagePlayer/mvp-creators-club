export const GIFT_PENDING = "pending_approval";
export const GIFT_HELD = "held";
export const GIFT_DECLINED = "declined";
export const GIFT_APPROVING = "approving";
export const GIFT_PLACED = "placed";
export const GIFT_CANCELLED = "cancelled";

export const GIFT_AWAITING_COPY = "Submitted — awaiting MVP team approval before dispatch";

export function giftStatusLabel(status: string): string {
  if (status === GIFT_PENDING) return "Pending Admin Approval";
  if (status === GIFT_HELD) return "On Hold";
  if (status === GIFT_DECLINED) return "Declined";
  if (status === GIFT_APPROVING) return "Approving";
  if (status === GIFT_PLACED) return "Confirmed · Ready to Fulfil";
  if (status === "shipped") return "Dispatched";
  if (status === "delivered") return "Delivered";
  if (status === GIFT_CANCELLED) return "Cancelled";
  return status;
}

export function giftAwaitingAdmin(status: string): boolean {
  return status === GIFT_PENDING || status === GIFT_HELD || status === GIFT_APPROVING;
}

export function giftCanFulfil(status: string): boolean {
  return status === GIFT_PLACED || status === "shipped";
}

export function giftHubStatus(status: string, tracking?: string | null): string {
  if (status === GIFT_PENDING || status === GIFT_APPROVING) return "Placing your VIP gift order";
  if (status === GIFT_HELD) return "On hold — MVP team review before dispatch";
  if (status === GIFT_DECLINED) return "Declined — this gift will not be dispatched";
  if (status === GIFT_CANCELLED) return "Cancelled — this gift order will not be dispatched";
  const label = giftStatusLabel(status);
  return tracking ? `${label} · ${tracking}` : label;
}

export function giftOrderOpen(status: string): boolean {
  return status !== GIFT_DECLINED && status !== GIFT_CANCELLED;
}

export const SHOPIFY_ADMIN_STORE = "the-modest-vintage-player";

export function shopifyAdminOrderUrl(orderId: string | null | undefined): string | null {
  const numeric = shopifyNumericOrderId(orderId);
  if (!numeric) return null;
  return `https://admin.shopify.com/store/${SHOPIFY_ADMIN_STORE}/orders/${numeric}`;
}

export function shopifyNumericOrderId(orderId: string | null | undefined): string | null {
  const raw = (orderId || "").trim();
  if (!raw) return null;
  const match = raw.match(/(\d+)\s*$/);
  return match?.[1] || null;
}
