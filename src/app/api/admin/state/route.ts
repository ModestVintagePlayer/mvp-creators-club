import { currentAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { backfillApprovedDiscounts, referralLink } from "@/lib/discounts";
import { redactEmailSecrets } from "@/lib/email-redact";
import { bad, json } from "@/lib/http";
import { readInstagramEmbedUrl } from "@/lib/instagram-embed";
import { payoutLedger } from "@/lib/payouts";
import { loadCatalog } from "@/lib/shopify";
import { promoteMatureCommissions } from "@/lib/affiliate";
import { refreshGiftFulfillmentsSoon } from "@/lib/gift-sync";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await currentAdmin())) return bad("Admin sign-in required.", 401);
  refreshGiftFulfillmentsSoon();
  await backfillApprovedDiscounts();
  await promoteMatureCommissions();
  const [creators, orders, uploads, contracts, emails, instagramEmbedUrl, catalog, payouts, affiliateOrders] = await Promise.all([
    sql("select * from creators order by created_at desc"),
    sql("select * from gift_orders order by created_at desc"),
    sql("select id, creator_id, stage, kind, title, filename, mime_type, byte_size, status, review_note, scaled_paid_ad, bonus_earned_at, created_at from content_uploads order by created_at desc"),
    sql("select id, creator_id, kind, title, reference, status, signed_name, signed_at, created_at, duration_months, retainer_terms from contracts order by created_at desc"),
    sql("select id, template, recipient, subject, status, provider, error, creator_id, created_at, body_html from email_log order by created_at desc limit 200"),
    readInstagramEmbedUrl(),
    loadCatalog(),
    payoutLedger(),
    sql("select id, creator_id, order_name, order_created_at, discount_code, status, commission_cents, currency from affiliate_orders order by order_created_at desc limit 200"),
  ]);
  const imageById = new Map(catalog.products.map((product) => [product.id, product.image]));
  return json({
    creators: creators.map((creator) => {
      const row = creator as { stage1_product_id?: string | null; discount_code?: string | null };
      return {
        ...creator,
        referral_link: row.discount_code ? referralLink(row.discount_code) : null,
        stage1_product_image: row.stage1_product_id ? imageById.get(row.stage1_product_id) || `/assets/pack/${row.stage1_product_id}.jpg` : null,
      };
    }),
    orders,
    uploads,
    contracts,
    emails: emails.map((email) => ({
      ...email,
      body_html: redactEmailSecrets(String((email as { body_html?: string }).body_html || "")),
    })),
    instagramEmbedUrl,
    payouts,
    affiliateOrders,
  });
}
