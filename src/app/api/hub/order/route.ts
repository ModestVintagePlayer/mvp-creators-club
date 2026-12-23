import { currentCreator } from "@/lib/auth";
import { blockedForRegion, isRegion } from "@/lib/catalog";
import { sql, sqlOne } from "@/lib/db";
import { sendAndLog } from "@/lib/email";
import { GIFT_DECLINED, GIFT_PENDING } from "@/lib/gifts";
import { assertSameOrigin, bad, cleanText, json, publicOrigin } from "@/lib/http";
import { newId } from "@/lib/ids";
import { adminNotificationEmail } from "@/lib/admin-notify";
import { giftOrderPendingEmail } from "@/lib/mail-templates";
import { loadCatalog } from "@/lib/shopify";
import { giftLabel, resolveChosenVariant } from "@/lib/variants";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);

  const body = (await request.json().catch(() => null)) as {
    stage?: string;
    productId?: string;
    variantId?: string;
    address?: string;
    country?: string;
  } | null;

  const stage = body?.stage === "s2" ? "s2" : "s1";
  const address = cleanText(body?.address, 300) || creator.address_line;
  const country = creator.country.trim().toUpperCase();
  const requestedCountry = cleanText(body?.country, 8).toUpperCase();
  if (!isRegion(country)) return bad("Gifts currently ship to the United States, Australia, and Canada only.");
  if (requestedCountry && requestedCountry !== country) {
    return bad("Gift orders ship to the country on your approved application.");
  }

  const kind = stage === "s2" ? "stage2" : "stage1";
  const signed = await sqlOne<{ id: string }>(
    "select id from contracts where creator_id = $1 and kind = $2 and status = 'signed'",
    [creator.id, kind],
  );
  if (!signed) return bad("Please sign your agreement before placing the gift order.");

  if (stage === "s1" && creator.stage !== "s1" && creator.stage !== "s2" && creator.stage !== "paid") {
    return bad("Your application is not approved yet.");
  }
  if (stage === "s2" && creator.stage !== "s2" && creator.stage !== "paid") {
    return bad("Stage 2 is not unlocked yet.");
  }

  const existing = await sqlOne<{ id: string; status: string }>(
    "select id, status from gift_orders where creator_id = $1 and stage = $2",
    [creator.id, stage],
  );
  if (existing && existing.status !== GIFT_DECLINED) return bad("This gift order has already been submitted.");

  const requestedProductId = cleanText(body?.productId, 120);
  const approvedProductId = (stage === "s2" ? creator.stage2_product_id : creator.stage1_product_id) || "";
  if (stage === "s1") {
    if (!approvedProductId) return bad("Your approved Stage 1 piece is missing.");
    if (requestedProductId && requestedProductId !== approvedProductId) {
      return bad("Stage 1 gifts must be the piece on your approved application.");
    }
  }
  const productId = stage === "s1" ? approvedProductId : requestedProductId || approvedProductId;
  const catalog = await loadCatalog();
  const product = catalog.products.find((item) => item.id === productId) || null;
  if (!product) return bad("Please choose a gift piece from the current catalog.");
  if (!product.inStock) return bad("That piece is currently out of stock.");
  if (stage === "s1" && product.stage2) return bad("Golf Bags and Punching Bags unlock after Stage 1.");
  if (stage === "s2" && !product.stage2) return bad("Please choose a Stage 2 gift, such as a Golf Bag or Punching Bag.");
  if (blockedForRegion(product, country)) return bad("That piece is available for US shipping only.");

  const requestedVariant = cleanText(body?.variantId, 180);
  const variantId = requestedVariant || (stage === "s1" ? creator.stage1_variant_id || "" : "");
  const chosen = resolveChosenVariant(product, variantId);
  if (chosen.error || !chosen.variant) return bad(chosen.error || "Please choose the hand, size, or weight for this piece.");
  if (!product.variants.some((variant) => variant.id === chosen.variant?.id)) {
    return bad("Please choose a valid option for this piece.");
  }
  const variantTitle = chosen.variant.title === "Default" ? null : chosen.variant.title;

  await sql("update creators set address_line = $2, updated_at = now() where id = $1", [creator.id, address]);
  if (stage === "s1") {
    await sql(
      `update creators set stage1_variant_id = $2, stage1_variant_title = $3, stage1_variant_options = $4,
        stage1_shopify_variant_id = $5, updated_at = now() where id = $1`,
      [
        creator.id,
        chosen.variant.id,
        variantTitle,
        JSON.stringify(chosen.variant.options || {}),
        chosen.variant.shopifyVariantId ?? null,
      ],
    );
  }
  if (stage === "s2") {
    await sql("update creators set stage2_product_id = $2, stage2_product_title = $3, updated_at = now() where id = $1", [
      creator.id,
      product.id,
      product.title,
    ]);
  }

  const id = existing?.id || newId("go");
  if (existing) {
    await sql(
      `update gift_orders set
        product_id = $2, product_title = $3, product_image = $4, shopify_variant_id = $5,
        shopify_draft_id = null, shopify_order_ref = null, status = $6, shipping_address = $7,
        mode = 'awaiting', variant_id = $8, variant_title = $9, variant_options = $10,
        tracking_number = null, tracking_url = null, shipped_at = null, delivered_at = null
       where id = $1 and status = $11`,
      [
        id,
        product.id,
        product.title,
        product.image,
        chosen.variant.shopifyVariantId ?? product.shopifyVariantId ?? null,
        GIFT_PENDING,
        address,
        chosen.variant.id,
        variantTitle,
        JSON.stringify(chosen.variant.options || {}),
        GIFT_DECLINED,
      ],
    );
  } else {
    await sql(
      `insert into gift_orders (
        id, creator_id, stage, product_id, product_title, product_image, shopify_variant_id, shopify_draft_id,
        shopify_order_ref, status, shipping_address, mode, variant_id, variant_title, variant_options
      ) values ($1,$2,$3,$4,$5,$6,$7,null,null,$8,$9,'awaiting',$10,$11,$12)`,
      [
        id,
        creator.id,
        stage,
        product.id,
        product.title,
        product.image,
        chosen.variant.shopifyVariantId ?? product.shopifyVariantId ?? null,
        GIFT_PENDING,
        address,
        chosen.variant.id,
        variantTitle,
        JSON.stringify(chosen.variant.options || {}),
      ],
    );
  }

  const origin = publicOrigin(request);
  const ping = giftOrderPendingEmail({
    name: creator.full_name,
    email: creator.email,
    stage: stage === "s2" ? "Stage 2" : "Stage 1",
    product: giftLabel(product.title, variantTitle),
    reviewUrl: `${origin}/admin?tab=gifts`,
    instagram: creator.instagram,
    tiktok: creator.tiktok,
    youtube: creator.youtube,
  });
  await sendAndLog({ template: "gift_order_pending", to: adminNotificationEmail(), creatorId: creator.id, ...ping });

  return json({
    ok: true,
    id,
    status: GIFT_PENDING,
    message: "Submitted — awaiting MVP team approval before dispatch",
  });
}
