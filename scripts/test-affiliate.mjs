import { createHmac } from "node:crypto";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const adminKey = process.env.ADMIN_ACCESS_KEY || "";
const webhookSecret = process.env.SHOPIFY_WEBHOOK_SECRET || "";
const origin = base;

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` · ${detail}` : ""}`);
  }
}

function cookieHeader(jar) {
  return [...jar.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
}

function storeCookies(jar, response) {
  const raw = response.headers.getSetCookie?.() || [];
  for (const item of raw) {
    const [pair] = item.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
}

async function request(path, { method = "GET", jar, body, headers = {} } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      origin,
      ...(jar ? { cookie: cookieHeader(jar) } : {}),
      ...(body && !(body instanceof String) && typeof body !== "string" ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    redirect: "manual",
  });
  if (jar) storeCookies(jar, response);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { response, text, json };
}

function sign(raw) {
  return createHmac("sha256", webhookSecret).update(raw, "utf8").digest("base64");
}

async function postWebhook(payload, topic, id) {
  const raw = JSON.stringify(payload);
  const headers = {
    "content-type": "application/json",
    "x-shopify-topic": topic,
    "x-shopify-webhook-id": id,
  };
  if (webhookSecret) headers["x-shopify-hmac-sha256"] = sign(raw);
  return request("/api/shopify/webhooks", { method: "POST", body: raw, headers });
}

const health = await request("/api/health");
check("health endpoint", health.response.ok && health.json?.ok === true, health.text);

const session = await request("/api/admin/session");
check("admin session never returns a generated key", session.json?.localPreviewKey == null);
check("admin key login requires configured key", Boolean(adminKey));

const adminJar = new Map();
const badLogin = await request("/api/admin/login", { method: "POST", jar: adminJar, body: { key: "wrong-key" } });
check("wrong admin key rejected", badLogin.response.status === 401);

const login = await request("/api/admin/login", { method: "POST", jar: adminJar, body: { key: adminKey } });
check("admin key login", login.response.ok, login.text);

const stateBefore = await request("/api/admin/state", { jar: adminJar });
const maya = (stateBefore.json?.creators || []).find((row) => row.email === "maya.ellison@example.com");
check("seeded pending creator exists", Boolean(maya));

const approve = await request("/api/admin/action", { method: "POST", jar: adminJar, body: { action: "approve", id: maya.id } });
check("approve creator", approve.response.ok, approve.text);

const stateAfter = await request("/api/admin/state", { jar: adminJar });
const approved = (stateAfter.json?.creators || []).find((row) => row.id === maya.id);
check("approval creates discount code", Boolean(approved?.discount_code), JSON.stringify(approved?.discount_code));
check("referral link uses store discount path", approved?.referral_link === `https://www.modestvintageplayer.com/discount/${approved?.discount_code}`);
check("mock status when Shopify is not configured", approved?.discount_status === "mock" || approved?.discount_status === "pending" || approved?.discount_status === "active");
const approvalMail = (stateAfter.json?.emails || []).find((row) => row.template === "application_approved" && row.recipient === "maya.ellison@example.com");
check(
  "approval email includes code and referral link",
  Boolean(approvalMail?.body_html?.includes(approved.discount_code) && approvalMail?.body_html?.includes(approved.referral_link)),
);

const edited = "MAYAEDIT10";
const saveCode = await request("/api/admin/action", {
  method: "POST",
  jar: adminJar,
  body: { action: "update_discount_code", id: maya.id, code: edited },
});
check("admin can edit discount code", saveCode.response.ok, saveCode.text);

const preview = await request("/api/admin/preview-creator", { method: "POST", jar: adminJar, body: { creatorId: maya.id } });
check("admin preview opens creator hub", preview.response.ok, preview.text);

const hub = await request("/api/hub/me", { jar: adminJar });
check("hub shows edited code", hub.json?.creator?.discount_code === edited, hub.json?.creator?.discount_code);
check("hub shows referral link", hub.json?.creator?.referral_link === `https://www.modestvintageplayer.com/discount/${edited}`);
check("hub earnings start empty", hub.json?.earnings?.totalOrders === 0);

if (webhookSecret) {
  const unsigned = await request("/api/shopify/webhooks", {
    method: "POST",
    body: JSON.stringify({ id: 1 }),
    headers: { "content-type": "application/json", "x-shopify-topic": "orders/create" },
  });
  check("webhook rejects missing HMAC", unsigned.response.status === 401);
}

const recentOrder = {
  id: 9001,
  admin_graphql_api_id: "gid://shopify/Order/9001",
  name: "#9001",
  created_at: new Date().toISOString(),
  email: "buyer@example.com",
  tags: "",
  discount_codes: [{ code: edited, amount: "10.00", type: "percentage" }],
  landing_site: "/discount/" + edited,
  note_attributes: [],
  financial_status: "paid",
  taxes_included: false,
  subtotal_price: "100.00",
  current_subtotal_price: "100.00",
  total_tax: "8.00",
  current_total_tax: "8.00",
  currency: "USD",
};
const created = await postWebhook(recentOrder, "orders/create", "wh-9001");
check("order webhook accepted", created.response.ok, created.text);

const hubAfterOrder = await request("/api/hub/me", { jar: adminJar });
const pendingOrder = (hubAfterOrder.json?.earnings?.orders || []).find((row) => row.orderName === "#9001");
check("recent order is pending during 30-day hold", pendingOrder?.status === "pending", JSON.stringify(pendingOrder));
check("commission is 15% of product subtotal", pendingOrder?.commissionCents === 1500, String(pendingOrder?.commissionCents));
check("hub order list has no customer email", !JSON.stringify(hubAfterOrder.json?.earnings || {}).includes("buyer@example.com"));

const selfOrder = {
  ...recentOrder,
  id: 9002,
  admin_graphql_api_id: "gid://shopify/Order/9002",
  name: "#9002",
  email: "maya.ellison@example.com",
};
await postWebhook(selfOrder, "orders/create", "wh-9002");
const hubAfterSelf = await request("/api/hub/me", { jar: adminJar });
check("self-referral is not attributed", !(hubAfterSelf.json?.earnings?.orders || []).some((row) => row.orderName === "#9002"));

const refOrder = {
  ...recentOrder,
  id: 9003,
  admin_graphql_api_id: "gid://shopify/Order/9003",
  name: "#9003",
  discount_codes: [],
  landing_site: "https://www.modestvintageplayer.com/collections/all?ref=" + edited,
  created_at: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(),
  current_subtotal_price: "80.00",
  subtotal_price: "80.00",
};
await postWebhook(refOrder, "orders/create", "wh-9003");
const hubAfterRef = await request("/api/hub/me", { jar: adminJar });
const matured = (hubAfterRef.json?.earnings?.orders || []).find((row) => row.orderName === "#9003");
check("referral link attribution works", Boolean(matured), JSON.stringify(hubAfterRef.json?.earnings?.orders));
check("order older than 30 days is approved", matured?.status === "approved", matured?.status);
check("approved commission uses net subtotal", matured?.commissionCents === 1200, String(matured?.commissionCents));

const partial = {
  ...recentOrder,
  id: 9001,
  admin_graphql_api_id: "gid://shopify/Order/9001",
  name: "#9001",
  financial_status: "partially_refunded",
  current_subtotal_price: "40.00",
  subtotal_price: "100.00",
};
await postWebhook(partial, "orders/updated", "wh-9001-update");
const hubAfterPartial = await request("/api/hub/me", { jar: adminJar });
const adjusted = (hubAfterPartial.json?.earnings?.orders || []).find((row) => row.orderName === "#9001");
check("partial refund adjusts commission", adjusted?.commissionCents === 600, String(adjusted?.commissionCents));

const cancelled = {
  ...refOrder,
  cancelled_at: new Date().toISOString(),
  financial_status: "voided",
};
await postWebhook(cancelled, "orders/cancelled", "wh-9003-cancel");
const hubAfterCancel = await request("/api/hub/me", { jar: adminJar });
const voided = (hubAfterCancel.json?.earnings?.orders || []).find((row) => row.orderName === "#9003");
check("cancelled order voids commission", voided?.status === "voided" && voided?.commissionCents === 0, JSON.stringify(voided));

const payoutSave = await request("/api/hub/payout-method", {
  method: "POST",
  jar: adminJar,
  body: { method: "wise", email: "maya.payout@example.com" },
});
check("creator can save Wise payout email", payoutSave.response.ok, payoutSave.text);

const matureAgain = {
  ...recentOrder,
  id: 9004,
  admin_graphql_api_id: "gid://shopify/Order/9004",
  name: "#9004",
  created_at: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
  current_subtotal_price: "200.00",
  subtotal_price: "200.00",
};
await postWebhook(matureAgain, "orders/create", "wh-9004");

const ledger = await request("/api/admin/state", { jar: adminJar });
const payoutRow = (ledger.json?.payouts || []).find((row) => row.creatorId === maya.id);
check("admin ledger shows payout email", payoutRow?.payoutEmail === "maya.payout@example.com");
check("admin ledger shows approved balance", (payoutRow?.approvedCents || 0) >= 3000, String(payoutRow?.approvedCents));

const csv = await request("/api/admin/payouts/export", { jar: adminJar });
check("payout CSV export", csv.response.ok && csv.text.includes("approved_to_pay") && csv.text.includes("maya.payout@example.com"), csv.text.slice(0, 180));

const paid = await request("/api/admin/action", {
  method: "POST",
  jar: adminJar,
  body: { action: "mark_paid", id: maya.id, amount: (payoutRow.approvedCents || 0) / 100, note: "December payout" },
});
check("admin can mark payout paid", paid.response.ok, paid.text);

const hubPaid = await request("/api/hub/me", { jar: adminJar });
check("hub total paid updates", (hubPaid.json?.earnings?.paidCents || 0) >= 3000, String(hubPaid.json?.earnings?.paidCents));
check("hub approved balance clears after payout", (hubPaid.json?.earnings?.approvedCents || 0) === 0, String(hubPaid.json?.earnings?.approvedCents));

const sync = await request("/api/admin/action", { method: "POST", jar: adminJar, body: { action: "sync_orders", id: "shopify" } });
check("manual sync works without Shopify credentials", sync.response.ok && sync.json?.mode === "mock", sync.text);

const giftBypass = await request("/api/hub/order", {
  method: "POST",
  jar: adminJar,
  body: { stage: "s1", address: "418 Ocean Avenue, Santa Monica, CA 90401", country: "US" },
});
const giftState = await request("/api/admin/state", { jar: adminJar });
const gift = (giftState.json?.orders || []).find((row) => row.creator_id === maya.id);
check(
  "gift order is not created in Shopify before admin approval",
  !gift || gift.status === "pending_approval" || gift.status === "held",
  giftBypass.text,
);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
