export const GIFT_PENDING = "pending_approval";
export const GIFT_HELD = "held";
export const GIFT_DECLINED = "declined";
export const GIFT_APPROVING = "approving";
export const GIFT_PLACED = "placed";

export const GIFT_AWAITING_COPY = "Submitted — awaiting MVP team approval before dispatch";

export function giftStatusLabel(status: string): string {
  if (status === GIFT_PENDING) return "Pending Admin Approval";
  if (status === GIFT_HELD) return "On Hold";
  if (status === GIFT_DECLINED) return "Declined";
  if (status === GIFT_APPROVING) return "Approving";
  if (status === GIFT_PLACED) return "Confirmed · Ready to Fulfil";
  if (status === "shipped") return "Dispatched";
  if (status === "delivered") return "Delivered";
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
  const label = giftStatusLabel(status);
  return tracking ? `${label} · ${tracking}` : label;
}
