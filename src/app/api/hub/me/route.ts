import { cookies } from "next/headers";
import { currentAdmin, currentCreator } from "@/lib/auth";
import { ensureStage1Contract } from "@/lib/program";
import { stage1AgreementSigned } from "@/lib/onboarding";
import { creatorEarnings } from "@/lib/affiliate";
import { emailTransportReady } from "@/lib/email";
import { sql } from "@/lib/db";
import { ensureCreatorDiscount, referralLink } from "@/lib/discounts";
import { json, bad } from "@/lib/http";
import { readInstagramEmbedUrl } from "@/lib/instagram-embed";
import { loadCatalog } from "@/lib/shopify";
import { refreshGiftFulfillmentsSoon } from "@/lib/gift-sync";

export const dynamic = "force-dynamic";

export async function GET() {
  const sessionCreator = await currentCreator();
  if (!sessionCreator) return bad("Please sign in to the Creator Hub.", 401);
  refreshGiftFulfillmentsSoon();
  await ensureStage1Contract(sessionCreator);
  const signed = await stage1AgreementSigned(sessionCreator.id);
  const creator = signed ? await ensureCreatorDiscount(sessionCreator.id).catch(() => sessionCreator) : sessionCreator;

  const [contracts, orders, uploads, catalog, instagramEmbedUrl, earnings] = await Promise.all([
    sql("select id, kind, title, reference, status, signed_name, signed_at, created_at, body_html from contracts where creator_id = $1 order by created_at", [creator.id]),
    sql("select id, stage, product_id, product_title, product_image, shopify_order_ref, shopify_order_id, status, tracking_number, tracking_url, fulfillments_json, mode, variant_title, bag_json, shipping_address, created_at, shipped_at, delivered_at from gift_orders where creator_id = $1 order by created_at", [creator.id]),
    sql("select id, stage, kind, title, filename, mime_type, byte_size, status, review_note, scaled_paid_ad, bonus_earned_at, created_at from content_uploads where creator_id = $1 order by created_at desc", [creator.id]),
    signed ? loadCatalog() : Promise.resolve({ products: [], source: "catalog" as const }),
    readInstagramEmbedUrl(),
    signed ? creatorEarnings(creator.id) : Promise.resolve(null),
  ]);

  return json({
    creator: {
      ...creator,
      discount_code: signed ? creator.discount_code : null,
      referral_link: signed && creator.discount_code ? referralLink(creator.discount_code) : null,
    },
    contracts,
    orders,
    uploads,
    catalog: catalog.products,
    catalogSource: catalog.source,
    emailSignIn: emailTransportReady(),
    instagramEmbedUrl,
    earnings,
    agreementSigned: signed,
    adminPreview: (await cookies()).get("mvp_hub_preview")?.value === "1" && (await currentAdmin()),
  });
}
