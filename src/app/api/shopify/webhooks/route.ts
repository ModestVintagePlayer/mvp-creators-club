import {
  ingestRefundPayload,
  ingestRestOrder,
  productionRuntime,
  rememberWebhook,
  verifyShopifyHmac,
  webhookSecretConfigured,
} from "@/lib/affiliate";
import { markGiftOrderCancelledFromShopify } from "@/lib/program";
import { syncGiftOrderFromWebhook } from "@/lib/gift-sync";

export const dynamic = "force-dynamic";

const MAX_BODY = 1024 * 1024;

export async function POST(request: Request) {
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET?.trim() || "";
  if (!secret && productionRuntime()) {
    return new Response("Webhook secret is not configured.", { status: 503 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response("Payload too large.", { status: 413 });

  if (webhookSecretConfigured()) {
    const hmac = request.headers.get("x-shopify-hmac-sha256");
    if (!verifyShopifyHmac(raw, hmac, secret)) {
      return new Response("HMAC validation failed.", { status: 401 });
    }
  }

  if (!raw.startsWith("{")) return new Response("Invalid webhook payload.", { status: 401 });
  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return new Response("Invalid webhook payload.", { status: 401 });
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return new Response("Invalid webhook payload.", { status: 401 });
  }

  const topic = (request.headers.get("x-shopify-topic") || "").toLowerCase();
  const webhookId = request.headers.get("x-shopify-webhook-id") || "";
  const fresh = await rememberWebhook(webhookId, topic || "unknown");
  if (!fresh) return new Response("ok", { status: 200 });

  try {
    if (topic === "refunds/create") {
      await ingestRefundPayload(payload);
    } else if (topic === "orders/cancelled") {
      await markGiftOrderCancelledFromShopify(payload);
      await ingestRestOrder(payload);
    } else if (topic.startsWith("orders/") || payload.id || payload.admin_graphql_api_id) {
      await ingestRestOrder(payload);
      if (topic.startsWith("orders/")) {
        try {
          await syncGiftOrderFromWebhook(payload);
        } catch (error) {
          console.error("Gift fulfillment webhook sync failed:", error instanceof Error ? error.message : error);
        }
      }
    }
  } catch {
    return new Response("Webhook processing failed.", { status: 500 });
  }

  return new Response("ok", { status: 200 });
}
