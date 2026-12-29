import { orderProgressLabel, shipmentLabel, type StoredFulfillment } from "@/lib/gift-fulfillment";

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

export function GiftTracking({
  orderRef,
  status,
  fulfillments,
  trackingNumber,
  trackingUrl,
}: {
  orderRef?: string | null;
  status: string;
  fulfillments: StoredFulfillment[];
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}) {
  const progress = orderProgressLabel(status, fulfillments);
  return (
    <div className="gift-tracking">
      {orderRef ? <p className="mc-k">Order {orderRef}</p> : null}
      <p className="gift-progress">{progress}</p>
      {fulfillments.length === 0 && trackingNumber ? (
        <p className="mc-meta plain">
          {trackingNumber}
          {trackingUrl ? <> · <a href={trackingUrl} target="_blank" rel="noreferrer">Track package</a></> : null}
        </p>
      ) : null}
      {fulfillments.map((shipment, index) => (
        <div className="gift-shipment" key={shipment.id || index}>
          <p className="gift-shipment-status">
            {fulfillments.length > 1 ? `Shipment ${index + 1} · ` : ""}
            {shipmentLabel(shipment)}
          </p>
          {shipment.tracking.map((entry, entryIndex) => (
            <p className="mc-meta plain" key={`${shipment.id}-${entryIndex}`}>
              {[entry.company, entry.number].filter(Boolean).join(" · ")}
              {entry.url ? <> · <a href={entry.url} target="_blank" rel="noreferrer">Track package</a></> : null}
            </p>
          ))}
          {shipment.estimatedDeliveryAt ? (
            <p className="mc-meta plain">Estimated delivery {new Date(shipment.estimatedDeliveryAt).toLocaleDateString()}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
