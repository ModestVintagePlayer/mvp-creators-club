import { fulfillmentDelivered, shipmentLabel, type StoredFulfillment } from "@/lib/gift-fulfillment";

const STEPS = ["Confirmed", "Shipped", "Delivered"] as const;

export function giftTrackingVisible(status: string): boolean {
  return status === "placed" || status === "shipped" || status === "delivered";
}

export function parseFulfillments(value: unknown): StoredFulfillment[] {
  if (!value) return [];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as StoredFulfillment[]) : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? (value as StoredFulfillment[]) : [];
}

function formatGiftDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function currentStep(status: string, fulfillments: StoredFulfillment[]): number {
  if (status === "delivered") return 2;
  if (status === "shipped" || fulfillments.length > 0) return 1;
  return 0;
}

function displayShipment(item: StoredFulfillment, orderDelivered: boolean): StoredFulfillment {
  if (!orderDelivered || fulfillmentDelivered(item)) return item;
  return { ...item, displayStatus: "DELIVERED", deliveredAt: item.deliveredAt || new Date().toISOString() };
}

function TrackLink({
  href,
  disableLinks,
}: {
  href: string;
  disableLinks?: boolean;
}) {
  return (
    <a
      className="gift-track-link"
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={disableLinks ? (event) => event.preventDefault() : undefined}
    >
      Track package
    </a>
  );
}

export function GiftTracking({
  orderRef,
  status,
  fulfillments,
  trackingNumber,
  trackingUrl,
  compact,
  disableLinks,
}: {
  orderRef?: string | null;
  status: string;
  fulfillments: StoredFulfillment[];
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  compact?: boolean;
  disableLinks?: boolean;
}) {
  if (!giftTrackingVisible(status)) return null;

  const orderDelivered = status === "delivered";
  const shipments = (
    fulfillments.length > 0
      ? fulfillments
      : trackingNumber || trackingUrl
        ? [{
            id: "legacy",
            status: "",
            displayStatus: orderDelivered ? "DELIVERED" : "",
            createdAt: null,
            inTransitAt: null,
            estimatedDeliveryAt: null,
            deliveredAt: orderDelivered ? new Date().toISOString() : null,
            tracking: [{ company: null, number: trackingNumber || null, url: trackingUrl || null }],
          } satisfies StoredFulfillment]
        : []
  ).map((item) => displayShipment(item, orderDelivered));
  const step = currentStep(status, shipments);
  const stepLabel = STEPS[step];

  return (
    <div className={`gift-tracking${compact ? " compact" : ""}`}>
      {orderRef ? <p className="mc-k">Order {orderRef}</p> : null}
      <ol className="gift-steps" aria-label="Order progress">
        {STEPS.map((label, index) => (
          <li key={label} className={index < step ? "done" : index === step ? "current" : undefined}>
            <span className="gift-step-dot" aria-hidden="true" />
            <span className="gift-step-label">{label}</span>
          </li>
        ))}
      </ol>
      {shipments.length === 0 ? (
        <p className="gift-track-pending">Tracking details will appear here when available.</p>
      ) : (
        shipments.map((shipment, index) => {
          const label = shipmentLabel(shipment);
          const showStatus = shipments.length > 1 || label !== stepLabel;
          const hasTracking = shipment.tracking.some((entry) => entry.number || entry.url);
          const eta = !orderDelivered && !fulfillmentDelivered(shipment) && shipment.estimatedDeliveryAt
            ? formatGiftDate(shipment.estimatedDeliveryAt)
            : "";
          return (
            <div className="gift-shipment" key={shipment.id || index}>
              {showStatus ? (
                <p className="gift-shipment-status">
                  {shipments.length > 1 ? `Shipment ${index + 1} · ` : ""}
                  {label}
                </p>
              ) : shipments.length > 1 ? (
                <p className="gift-shipment-status">Shipment {index + 1}</p>
              ) : null}
              {hasTracking ? (
                shipment.tracking.map((entry, entryIndex) => (
                  <div className="gift-track-row" key={`${shipment.id}-${entryIndex}`}>
                    {entry.company || entry.number ? (
                      <p className="gift-track-line">
                        {[entry.company, entry.number].filter(Boolean).join(" · ")}
                      </p>
                    ) : null}
                    {entry.url ? <TrackLink href={entry.url} disableLinks={disableLinks} /> : null}
                  </div>
                ))
              ) : (
                <p className="gift-track-pending">Tracking details will appear here when available.</p>
              )}
              {eta ? <p className="gift-track-eta">Estimated delivery {eta}</p> : null}
            </div>
          );
        })
      )}
    </div>
  );
}
