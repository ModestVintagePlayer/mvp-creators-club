import { currentCreator } from "@/lib/auth";
import { blockedForRegion, isRegion } from "@/lib/catalog";
import {
  bagItemQuantity,
  bagLabel,
  parseStage1Bag,
  resolveStage1BagItems,
  validateStage1Bag,
  type Stage1BagInput,
} from "@/lib/creator-bag";
import { sql, sqlOne } from "@/lib/db";
import { sendAndLog } from "@/lib/email";
import { GIFT_APPROVING, GIFT_CANCELLED, GIFT_DECLINED, GIFT_PLACED, giftOrderOpen } from "@/lib/gifts";
import { assertSameOrigin, bad, cleanText, json, publicOrigin } from "@/lib/http";
import { newId } from "@/lib/ids";
import { adminNotificationEmail } from "@/lib/admin-notify";
import { giftOrderFailedEmail, giftOrderPlacedEmail } from "@/lib/mail-templates";
import { formatShippingAddress, parseShippingDetails, shippingMissing } from "@/lib/shipping";
import { createGiftDraftOrder, GiftOrderIncompleteError, loadCatalog } from "@/lib/shopify";
import { giftLabel, resolveChosenVariant } from "@/lib/variants";

export const dynamic = "force-dynamic";

type ExistingOrder = {
  id: string;
  status: string;
  shopify_order_ref: string | null;
  shopify_draft_id: string | null;
  shopify_order_id: string | null;
};

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const stage = body?.stage === "s2" ? "s2" : "s1";
  const country = creator.country.trim().toUpperCase();
  const requestedCountry = cleanText(body?.country, 8).toUpperCase();
  if (!isRegion(country)) return bad("Gifts currently ship to the United States, Australia, and Canada only.");
  if (requestedCountry && requestedCountry !== country) {
    return bad("Gift orders ship to the country on your approved application.");
  }
  if (creator.stage === "pending" || creator.stage === "declined") {
    return bad("Your application is not approved yet.");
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

  const existing = await sqlOne<ExistingOrder>(
    "select id, status, shopify_order_ref, shopify_draft_id, shopify_order_id from gift_orders where creator_id = $1 and stage = $2",
    [creator.id, stage],
  );
  if (existing && giftOrderOpen(existing.status) && existing.status !== GIFT_APPROVING) {
    return bad(
      existing.shopify_order_ref
        ? `This gift order has already been placed as ${existing.shopify_order_ref}.`
        : "This gift order has already been placed.",
    );
  }
  if (existing?.status === GIFT_APPROVING && existing.shopify_order_id) {
    return bad(`This gift order has already been placed as ${existing.shopify_order_ref || existing.shopify_order_id}.`);
  }

  const shipping = parseShippingDetails(body, {
    fullName: creator.full_name,
    addressLine: creator.address_line || "",
    city: creator.city,
    region: creator.region,
    postcode: creator.postcode,
    country,
  });
  const missing = shippingMissing(shipping);
  if (missing) return bad(missing);
  const address = formatShippingAddress(shipping);

  const catalog = await loadCatalog();
  const id = existing?.id || newId("go");
  const retrying = existing?.status === GIFT_APPROVING;
  const reopen = existing?.status === GIFT_DECLINED || existing?.status === GIFT_CANCELLED;
  const restoreStatus = reopen ? existing?.status || GIFT_DECLINED : null;

  if (stage === "s1") {
    const rawItems = Array.isArray(body?.items) ? (body.items as Stage1BagInput[]) : [];
    const storedBag = parseStage1Bag(creator.stage1_bag_json);
    const bagInputs =
      rawItems.length > 0
        ? rawItems.map((item) => ({
            productId: cleanText(item?.productId, 120),
            variantId: cleanText(item?.variantId, 180),
            quantity: Number(item?.quantity) || 1,
          }))
        : storedBag.length > 0
          ? storedBag.map((item) => ({
              productId: item.productId,
              variantId: item.variantId || "",
              quantity: bagItemQuantity(item),
            }))
          : creator.stage1_product_id
            ? [{ productId: creator.stage1_product_id, variantId: cleanText(body?.variantId, 180) || creator.stage1_variant_id || "", quantity: 1 }]
            : [];
    if (bagInputs.length === 0) return bad("Please add at least one Stage 1 Creator Pack item.");

    const resolved = resolveStage1BagItems(catalog.products, bagInputs);
    if (resolved.error) return bad(resolved.error);
    const valid = validateStage1Bag(resolved.items, catalog.products, country);
    if (!valid.ok) return bad(valid.error);

    const first = resolved.items[0];
    const label = bagLabel(resolved.items);
    const lineItems = resolved.items.map((item) => {
      const product = catalog.products.find((entry) => entry.id === item.productId);
      if (!product) throw new Error("Please choose Stage 1 Creator Pack items from the current catalog.");
      return { product, variantId: item.shopifyVariantId, quantity: bagItemQuantity(item) };
    });

    await persistCreatorShipping(creator.id, address, shipping);
    await sql(
      `update creators set stage1_product_id = $2, stage1_product_title = $3, stage1_variant_id = $4, stage1_variant_title = $5,
        stage1_variant_options = $6, stage1_shopify_variant_id = $7, stage1_bag_json = $8, updated_at = now() where id = $1`,
      [
        creator.id,
        first.productId,
        label,
        first.variantId,
        first.variantTitle,
        JSON.stringify(first.variantOptions || {}),
        first.shopifyVariantId,
        JSON.stringify(resolved.items),
      ],
    );

    if (!retrying) {
      const claimed = await claimGiftOrder({
        id,
        reopen,
        previousStatus: existing?.status || null,
        creatorId: creator.id,
        stage,
        productId: first.productId,
        productTitle: label,
        productImage: first.productImage,
        shopifyVariantId: first.shopifyVariantId,
        address,
        variantId: first.variantId,
        variantTitle: first.variantTitle,
        variantOptions: JSON.stringify(first.variantOptions || {}),
        bagJson: JSON.stringify(resolved.items),
      });
      if (!claimed) return bad("This gift order has already been placed.");
    }

    return finishShopifyOrder({
      request,
      creator,
      id,
      restoreStatus,
      existingDraftId: retrying ? existing?.shopify_draft_id : null,
      stageLabel: "Stage 1",
      productLabel: label,
      shopifyInput: {
        email: creator.email,
        name: `${shipping.firstName} ${shipping.lastName}`.trim(),
        address,
        country,
        product: lineItems[0].product,
        variantId: first.shopifyVariantId,
        lineItems,
        shipping,
        stage: "s1",
        handle: creator.handle || creator.instagram,
        note: `MVP Creators Club Stage 1 Creator Pack for ${creator.full_name} · ${label}`,
        creatorApproved: true,
      },
    });
  }

  const requestedProductId = cleanText(body?.productId, 120);
  const approvedProductId = creator.stage2_product_id || "";
  const productId = requestedProductId || approvedProductId;
  const product = catalog.products.find((item) => item.id === productId) || null;
  if (!product) return bad("Please choose a gift piece from the current catalog.");
  if (!product.inStock) return bad("That piece is currently out of stock.");
  if (!product.stage2) return bad("Please choose a Stage 2 gift, such as a Golf Bag or Punching Bag.");
  if (blockedForRegion(product, country)) return bad("That piece is available for US shipping only.");

  const requestedVariant = cleanText(body?.variantId, 180);
  const chosen = resolveChosenVariant(product, requestedVariant);
  if (chosen.error || !chosen.variant) return bad(chosen.error || "Please choose the hand, size, or weight for this piece.");
  if (!product.variants.some((variant) => variant.id === chosen.variant?.id)) {
    return bad("Please choose a valid option for this piece.");
  }
  const variantTitle = chosen.variant.title === "Default" ? null : chosen.variant.title;

  await persistCreatorShipping(creator.id, address, shipping);
  await sql("update creators set stage2_product_id = $2, stage2_product_title = $3, updated_at = now() where id = $1", [
    creator.id,
    product.id,
    product.title,
  ]);

  if (!retrying) {
    const claimed = await claimGiftOrder({
      id,
      reopen,
      previousStatus: existing?.status || null,
      creatorId: creator.id,
      stage,
      productId: product.id,
      productTitle: product.title,
      productImage: product.image,
      shopifyVariantId: chosen.variant.shopifyVariantId ?? product.shopifyVariantId ?? null,
      address,
      variantId: chosen.variant.id,
      variantTitle,
      variantOptions: JSON.stringify(chosen.variant.options || {}),
      bagJson: null,
    });
    if (!claimed) return bad("This gift order has already been placed.");
  }

  return finishShopifyOrder({
    request,
    creator,
    id,
    restoreStatus,
    existingDraftId: retrying ? existing?.shopify_draft_id : null,
    stageLabel: "Stage 2",
    productLabel: giftLabel(product.title, variantTitle),
    shopifyInput: {
      email: creator.email,
      name: `${shipping.firstName} ${shipping.lastName}`.trim(),
      address,
      country,
      product,
      variantId: chosen.variant.shopifyVariantId ?? product.shopifyVariantId ?? null,
      shipping,
      stage: "s2",
      handle: creator.handle || creator.instagram,
      note: `MVP Creators Club Stage 2 gift for ${creator.full_name} · ${giftLabel(product.title, variantTitle)}`,
      creatorApproved: true,
    },
  });
}

async function finishShopifyOrder(input: {
  request: Request;
  creator: { id: string; full_name: string; email: string; instagram: string | null; tiktok: string | null; youtube: string | null };
  id: string;
  restoreStatus: string | null;
  existingDraftId?: string | null;
  stageLabel: string;
  productLabel: string;
  shopifyInput: Parameters<typeof createGiftDraftOrder>[0];
}) {
  try {
    const shopify = await createGiftDraftOrder({
      ...input.shopifyInput,
      existingDraftId: input.existingDraftId,
    });
    if (shopify.mode === "shopify" && !shopify.orderId) {
      throw new GiftOrderIncompleteError(
        "The Shopify gift order is still a draft and was not confirmed. MVP has been notified.",
        shopify.draftId || "",
      );
    }
    await sql(
      `update gift_orders set status = $2, shopify_draft_id = $3, shopify_order_ref = $4, shopify_order_id = $5, mode = $6 where id = $1`,
      [input.id, GIFT_PLACED, shopify.draftId, shopify.ref, shopify.orderId, shopify.mode],
    );
    await notifyPlaced({
      request: input.request,
      creator: input.creator,
      stage: input.stageLabel,
      product: input.productLabel,
      orderRef: shopify.ref,
    });
    return json({
      ok: true,
      id: input.id,
      status: GIFT_PLACED,
      orderRef: shopify.ref,
      message: `Order confirmed ${shopify.ref}. Your $0 VIP Creator Pack is ready for fulfilment.`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The Shopify gift order could not be created.";
    if (error instanceof GiftOrderIncompleteError && error.draftId) {
      await sql("update gift_orders set shopify_draft_id = $2, status = $3 where id = $1", [
        input.id,
        error.draftId,
        GIFT_APPROVING,
      ]);
    } else {
      await releaseClaim(input.id, input.restoreStatus);
    }
    await notifyFailed({
      request: input.request,
      creator: input.creator,
      stage: input.stageLabel,
      product: input.productLabel,
      error: message,
    });
    return bad(message);
  }
}

async function persistCreatorShipping(
  creatorId: string,
  address: string,
  shipping: { city: string; province: string; zip: string },
) {
  await sql(
    "update creators set address_line = $2, city = $3, region = $4, postcode = $5, updated_at = now() where id = $1",
    [creatorId, address, shipping.city, shipping.province, shipping.zip],
  );
}

async function claimGiftOrder(input: {
  id: string;
  reopen: boolean;
  previousStatus: string | null;
  creatorId: string;
  stage: "s1" | "s2";
  productId: string;
  productTitle: string;
  productImage: string | null;
  shopifyVariantId: string | null;
  address: string;
  variantId: string | null;
  variantTitle: string | null;
  variantOptions: string;
  bagJson: string | null;
}): Promise<boolean> {
  if (input.reopen) {
    const updated = await sqlOne<{ id: string }>(
      `update gift_orders set
        product_id = $2, product_title = $3, product_image = $4, shopify_variant_id = $5,
        shopify_draft_id = null, shopify_order_ref = null, shopify_order_id = null, status = $6, shipping_address = $7,
        mode = 'awaiting', variant_id = $8, variant_title = $9, variant_options = $10, bag_json = $11,
        tracking_number = null, tracking_url = null, shipped_at = null, delivered_at = null
       where id = $1 and status = $12
       returning id`,
      [
        input.id,
        input.productId,
        input.productTitle,
        input.productImage,
        input.shopifyVariantId,
        GIFT_APPROVING,
        input.address,
        input.variantId,
        input.variantTitle,
        input.variantOptions,
        input.bagJson,
        input.previousStatus,
      ],
    );
    return Boolean(updated);
  }
  try {
    await sql(
      `insert into gift_orders (
        id, creator_id, stage, product_id, product_title, product_image, shopify_variant_id, shopify_draft_id,
        shopify_order_ref, status, shipping_address, mode, variant_id, variant_title, variant_options, bag_json
      ) values ($1,$2,$3,$4,$5,$6,$7,null,null,$8,$9,'awaiting',$10,$11,$12,$13)`,
      [
        input.id,
        input.creatorId,
        input.stage,
        input.productId,
        input.productTitle,
        input.productImage,
        input.shopifyVariantId,
        GIFT_APPROVING,
        input.address,
        input.variantId,
        input.variantTitle,
        input.variantOptions,
        input.bagJson,
      ],
    );
    return true;
  } catch {
    return false;
  }
}

async function releaseClaim(id: string, restoreStatus: string | null) {
  if (restoreStatus) {
    await sql("update gift_orders set status = $2 where id = $1 and status = $3", [id, restoreStatus, GIFT_APPROVING]);
    return;
  }
  await sql("delete from gift_orders where id = $1 and status = $2", [id, GIFT_APPROVING]);
}

async function notifyPlaced(input: {
  request: Request;
  creator: { id: string; full_name: string; email: string; instagram: string | null; tiktok: string | null; youtube: string | null };
  stage: string;
  product: string;
  orderRef: string;
}) {
  const origin = publicOrigin(input.request);
  const ping = giftOrderPlacedEmail({
    name: input.creator.full_name,
    email: input.creator.email,
    stage: input.stage,
    product: input.product,
    orderRef: input.orderRef,
    reviewUrl: `${origin}/admin?tab=gifts`,
    instagram: input.creator.instagram,
    tiktok: input.creator.tiktok,
    youtube: input.creator.youtube,
  });
  await sendAndLog({ template: "gift_order_placed", to: adminNotificationEmail(), creatorId: input.creator.id, ...ping }).catch(() => undefined);
}

async function notifyFailed(input: {
  request: Request;
  creator: { id: string; full_name: string; email: string };
  stage: string;
  product: string;
  error: string;
}) {
  const origin = publicOrigin(input.request);
  const ping = giftOrderFailedEmail({
    name: input.creator.full_name,
    email: input.creator.email,
    stage: input.stage,
    product: input.product,
    error: input.error,
    reviewUrl: `${origin}/admin?tab=gifts`,
  });
  await sendAndLog({ template: "gift_order_placed", to: adminNotificationEmail(), creatorId: input.creator.id, ...ping }).catch(() => undefined);
}
