import assert from "node:assert/strict";
import { planGiftFulfillmentUpdate, shouldPollGiftOrder, shipmentLabel } from "../src/lib/gift-fulfillment.ts";

const placed = { status: "placed", tracking_number: null, tracking_url: null };

const split = planGiftFulfillmentUpdate(placed, {
  displayFulfillmentStatus: "PARTIALLY_FULFILLED",
  fulfillments: [
    {
      id: "f1",
      status: "SUCCESS",
      displayStatus: "IN_TRANSIT",
      createdAt: "2026-12-01T00:00:00Z",
      trackingInfo: [{ company: "UPS", number: "1Z1", url: "https://www.ups.com/track?tracknum=1Z1" }],
    },
    {
      id: "f2",
      status: "SUCCESS",
      displayStatus: "CONFIRMED",
      createdAt: "2026-12-02T00:00:00Z",
      trackingInfo: [],
    },
    {
      id: "f3",
      status: "CANCELLED",
      displayStatus: "CANCELED",
      trackingInfo: [{ company: "UPS", number: "CANCEL", url: "https://example.com" }],
    },
  ],
});
assert.equal(split.fulfillments.length, 2);
assert.equal(split.ship, true);
assert.equal(split.deliver, false);
assert.equal(split.trackingNumber, "1Z1");
assert.equal(split.sendDispatchEmail, true);
assert.equal(shipmentLabel(split.fulfillments[1]), "Shipped");

const late = planGiftFulfillmentUpdate(
  { status: "shipped", tracking_number: null, tracking_url: null, shipped_at: "2026-12-01T00:00:00Z" },
  {
    displayFulfillmentStatus: "FULFILLED",
    fulfillments: [
      {
        id: "f1",
        status: "SUCCESS",
        displayStatus: "IN_TRANSIT",
        createdAt: "2026-12-01T00:00:00Z",
        trackingInfo: [{ company: "UPS", number: "LATE1", url: "http://insecure.example/track" }],
      },
    ],
  },
);
assert.equal(late.ship, false);
assert.equal(late.sendDispatchEmail, false);
assert.equal(late.trackingNumber, "LATE1");
assert.equal(late.trackingUrl, null);

const rerun = planGiftFulfillmentUpdate(
  { status: "shipped", tracking_number: "LATE1", shipped_at: "2026-12-01T00:00:00Z" },
  {
    displayFulfillmentStatus: "FULFILLED",
    fulfillments: [
      {
        id: "f1",
        status: "SUCCESS",
        displayStatus: "IN_TRANSIT",
        createdAt: "2026-12-01T00:00:00Z",
        trackingInfo: [{ company: "UPS", number: "LATE1", url: "https://www.ups.com/track?tracknum=LATE1" }],
      },
    ],
  },
);
assert.equal(rerun.sendDispatchEmail, false);
assert.equal(rerun.deliver, false);
assert.equal(rerun.trackingUrl, "https://www.ups.com/track?tracknum=LATE1");

const delivered = planGiftFulfillmentUpdate(placed, {
  displayFulfillmentStatus: "FULFILLED",
  fulfillments: [
    { id: "f1", status: "SUCCESS", displayStatus: "DELIVERED", deliveredAt: "2026-12-04T00:00:00Z", createdAt: "2026-12-01T00:00:00Z", trackingInfo: [] },
    { id: "f2", status: "SUCCESS", displayStatus: "IN_TRANSIT", deliveredAt: "2026-12-05T12:00:00Z", createdAt: "2026-12-02T00:00:00Z", trackingInfo: [] },
  ],
});
assert.equal(delivered.deliver, true);
assert.equal(delivered.sendDispatchEmail, false);
assert.equal(delivered.sendDeliveredEmail, true);
assert.equal(delivered.deliveredAt, "2026-12-05T12:00:00Z");

const manualRace = planGiftFulfillmentUpdate(
  { status: "shipped", shipped_at: "2026-12-01T00:00:00Z" },
  {
    displayFulfillmentStatus: "FULFILLED",
    fulfillments: [{ id: "f1", status: "SUCCESS", displayStatus: "CONFIRMED", createdAt: "2026-12-01T00:00:00Z", trackingInfo: [] }],
  },
);
assert.equal(manualRace.sendDispatchEmail, false);
assert.equal(manualRace.deliver, false);

const failed = planGiftFulfillmentUpdate(placed, {
  displayFulfillmentStatus: "IN_PROGRESS",
  fulfillments: [
    {
      id: "ok",
      status: "SUCCESS",
      displayStatus: "IN_TRANSIT",
      createdAt: "2026-12-01T00:00:00Z",
      trackingInfo: [{ company: "UPS", number: "OK1", url: "https://www.ups.com/track?tracknum=OK1" }],
    },
    { id: "fail", status: "FAILURE", displayStatus: "FAILURE", trackingInfo: [{ company: "UPS", number: "FAIL", url: "https://example.com" }] },
    { id: "err", status: "ERROR", displayStatus: "FAILURE", trackingInfo: [] },
  ],
});
assert.equal(failed.fulfillments.length, 1);
assert.equal(failed.trackingNumber, "OK1");
assert.equal(failed.ship, true);

const cancelled = planGiftFulfillmentUpdate(placed, { cancelledAt: "2026-12-03T00:00:00Z", fulfillments: [] });
assert.equal(cancelled.cancel, true);
assert.equal(cancelled.ship, false);

const declined = planGiftFulfillmentUpdate({ status: "declined" }, { cancelledAt: "2026-12-03T00:00:00Z", fulfillments: [] });
assert.equal(declined.cancel, false);

assert.equal(shouldPollGiftOrder({ status: "placed", shopify_order_id: "gid://shopify/Order/1" }), true);
assert.equal(shouldPollGiftOrder({ status: "pending_approval", shopify_order_id: "gid://shopify/Order/1" }), false);
assert.equal(
  shouldPollGiftOrder({ status: "shipped", shopify_order_id: "1", shipped_at: "2026-01-01T00:00:00Z" }, Date.parse("2026-12-29T00:00:00Z")),
  false,
);

console.log("gift fulfillment fixtures passed");
