import { agreementHtml, agreementTitle, type AgreementKind } from "./agreements";
import type { CreatorRow } from "./auth";
import { issueMagicLink } from "./auth";
import { sql, sqlOne } from "./db";
import { sendAndLog } from "./email";
import { GIFT_APPROVING, GIFT_DECLINED, GIFT_HELD, GIFT_PENDING, GIFT_PLACED, giftCanFulfil } from "./gifts";
import { newId } from "./ids";
import {
  agreementSignedEmail,
  applicationApprovedEmail,
  applicationDeclinedEmail,
  kitDispatchedEmail,
  stage2InviteEmail,
  stage3InviteEmail,
} from "./mail-templates";
import { sportLabelList } from "./catalog";
import { bagFromLegacy, bagLabel, parseStage1Bag } from "./creator-bag";
import { createGiftDraftOrder, GiftOrderIncompleteError, loadCatalog, resolveProduct } from "./shopify";
import { giftLabel } from "./variants";
import { ensureCreatorDiscount, referralLink } from "./discounts";
import type { StoredFulfillment } from "./gift-fulfillment";

export async function nextReference(): Promise<string> {
  const rows = await sql<{ reference: string }>("select reference from contracts");
  let highest = 199;
  for (const row of rows) {
    const match = String(row.reference || "").match(/MVP-AC-0*(\d+)/i);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value)) highest = Math.max(highest, value);
  }
  return `MVP-AC-0${highest + 1}`;
}

export async function createContract(creator: CreatorRow, kind: AgreementKind, extra?: { productTitle?: string | null; months?: number | null; terms?: string | null }): Promise<string> {
  const referenceBase = await nextReference();
  const reference = kind === "stage1" ? referenceBase : kind === "stage2" ? `${referenceBase}-S2` : `${referenceBase}-PP`;
  const id = newId("ct");
  const html = agreementHtml({
    kind,
    reference,
    creatorName: creator.full_name,
    email: creator.email,
    sports: sportLabelList(creator.sports || []),
    productTitle:
      extra?.productTitle ??
      (kind === "stage2"
        ? creator.stage2_product_title
        : "Chosen in the Creator Hub after signing"),
    durationMonths: extra?.months,
    retainerTerms: extra?.terms,
  });
  await sql(
    `insert into contracts (id, creator_id, kind, title, reference, status, body_html, retainer_terms, duration_months)
     values ($1,$2,$3,$4,$5,'sent',$6,$7,$8)`,
    [id, creator.id, kind, agreementTitle(kind), reference, html, extra?.terms ?? null, extra?.months ?? null],
  );
  return id;
}

export async function ensureStage1Contract(creator: CreatorRow): Promise<void> {
  const existing = await sqlOne<{ id: string; status: string }>(
    "select id, status from contracts where creator_id = $1 and kind = 'stage1' order by created_at desc",
    [creator.id],
  );
  if (existing?.status === "signed") return;
  if (existing) {
    await refreshUnsignedContract(existing.id, creator, "stage1");
    return;
  }
  if (creator.stage === "pending" || creator.stage === "declined") return;
  await createContract(creator, "stage1");
}

async function refreshUnsignedContract(contractId: string, creator: CreatorRow, kind: AgreementKind): Promise<void> {
  const contract = await sqlOne<{ reference: string; status: string; duration_months: number | null; retainer_terms: string | null }>(
    "select reference, status, duration_months, retainer_terms from contracts where id = $1",
    [contractId],
  );
  if (!contract || contract.status === "signed") return;
  const html = agreementHtml({
    kind,
    reference: contract.reference,
    creatorName: creator.full_name,
    email: creator.email,
    sports: sportLabelList(creator.sports || []),
    productTitle: kind === "stage2" ? creator.stage2_product_title : "Chosen in the Creator Hub after signing",
    durationMonths: contract.duration_months,
    retainerTerms: contract.retainer_terms,
  });
  await sql("update contracts set title = $2, body_html = $3 where id = $1 and status <> 'signed'", [
    contractId,
    agreementTitle(kind),
    html,
  ]);
}

export async function sendAcceptanceEmail(creator: CreatorRow, origin: string): Promise<{ status: string }> {
  const token = await issueMagicLink(creator.id);
  const hubUrl = `${origin}/hub/enter?token=${encodeURIComponent(token)}`;
  const mail = applicationApprovedEmail(creator.full_name, hubUrl, (creator.sports || []).join(" · "));
  return sendAndLog({ template: "application_approved", to: creator.email, creatorId: creator.id, ...mail });
}

export async function approveCreator(creatorId: string, origin: string): Promise<{ creator: CreatorRow; emailSent: boolean; email: string }> {
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [creatorId]);
  if (!creator) throw new Error("Application not found");
  if (creator.stage !== "pending") throw new Error("Only pending applications can be approved");

  const claimed = await sqlOne<{ id: string }>(
    "update creators set stage = 's1', approved_at = now(), next_steps_open = true, updated_at = now() where id = $1 and stage = 'pending' returning id",
    [creatorId],
  );
  if (!claimed) throw new Error("This application has already been accepted.");

  try {
    const withCode = await ensureCreatorDiscount(creatorId);
    await createContract(withCode, "stage1");
    const sent = await sendAcceptanceEmail(withCode, origin);
    return { creator: withCode, emailSent: sent.status === "sent" || sent.status === "logged", email: withCode.email };
  } catch (error) {
    const contract = await sqlOne<{ id: string }>("select id from contracts where creator_id = $1 and kind = 'stage1'", [creatorId]);
    if (!contract) {
      await sql(
        "update creators set stage = 'pending', approved_at = null, next_steps_open = false, updated_at = now() where id = $1 and stage = 's1'",
        [creatorId],
      );
    }
    throw error;
  }
}

export async function resendAcceptanceEmail(creatorId: string, origin: string): Promise<{ emailSent: boolean; email: string }> {
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [creatorId]);
  if (!creator) throw new Error("Creator not found");
  if (creator.stage === "pending" || creator.stage === "declined") throw new Error("Only accepted creators can receive an acceptance email.");
  const signed = await sqlOne<{ id: string }>(
    "select id from contracts where creator_id = $1 and kind = 'stage1' and status = 'signed'",
    [creatorId],
  );
  if (signed) throw new Error("This creator has already signed the agreement.");
  await ensureStage1Contract(creator);
  const sent = await sendAcceptanceEmail(creator, origin);
  return { emailSent: sent.status === "sent" || sent.status === "logged", email: creator.email };
}

export async function sendSignedAgreementEmail(
  creator: CreatorRow,
  origin: string,
  html: string,
  title: string,
  kind: "stage1" | "stage2" | "paid",
): Promise<void> {
  const mail = agreementSignedEmail(creator.full_name, `${origin}/hub`, html, title, kind);
  await sendAndLog({ template: "agreement_signed", to: creator.email, creatorId: creator.id, ...mail });
}

export async function markCollabsInvited(creatorId: string, invited: boolean, code: string): Promise<void> {
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [creatorId]);
  if (!creator) throw new Error("Creator not found");
  if (creator.stage === "pending" || creator.stage === "declined") {
    throw new Error("Collabs invites are for approved creators.");
  }
  await sql(
    `update creators
     set collabs_invited_at = case when $2 then coalesce(collabs_invited_at, now()) else null end,
         collabs_code = $3,
         updated_at = now()
     where id = $1`,
    [creatorId, invited, code || null],
  );
}

export async function declineCreator(creatorId: string, origin?: string): Promise<void> {
  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [creatorId]);
  if (!creator) throw new Error("Application not found");
  if (creator.stage !== "pending") throw new Error("Only pending applications can be declined");
  await sql("update creators set stage = 'declined', declined_at = now(), updated_at = now() where id = $1", [creatorId]);
  const mail = applicationDeclinedEmail(creator.full_name, origin);
  await sendAndLog({ template: "application_declined", to: creator.email, creatorId: creator.id, ...mail });
}

export async function inviteStage2(creatorId: string, origin: string): Promise<{ emailSent: boolean; email: string }> {
  const claimed = await sqlOne<CreatorRow>(
    "update creators set stage = 's2', updated_at = now() where id = $1 and stage = 's1' returning *",
    [creatorId],
  );
  if (!claimed) throw new Error("Stage 2 invites are for Stage 1 creators");
  await createContract(claimed, "stage2");
  const token = await issueMagicLink(claimed.id);
  const mail = stage2InviteEmail(claimed.full_name, `${origin}/hub/enter?token=${encodeURIComponent(token)}`, sportLabelList(claimed.sports || []));
  const sent = await sendAndLog({ template: "stage2_invite", to: claimed.email, creatorId: claimed.id, ...mail }).catch(() => ({ status: "failed" }));
  return { emailSent: sent.status === "sent" || sent.status === "logged", email: claimed.email };
}

export async function invitePaid(creatorId: string, origin: string, months: number, terms: string): Promise<{ emailSent: boolean; email: string }> {
  const duration = months === 4 || months === 5 || months === 6 ? months : 3;
  const retainer = terms.trim() || "3–6 month paid contracts for content creation, reviewed with the creator before signing.";
  const claimed = await sqlOne<CreatorRow>(
    `update creators set stage = 'paid', paid_duration_months = $2, paid_retainer_terms = $3, updated_at = now()
     where id = $1 and stage in ('s1', 's2')
     returning *`,
    [creatorId, duration, retainer],
  );
  if (!claimed) throw new Error("This creator cannot be invited to the paid program");
  await createContract(claimed, "paid", { months: duration, terms: retainer });
  const token = await issueMagicLink(claimed.id);
  const mail = stage3InviteEmail(claimed.full_name, `${origin}/hub/enter?token=${encodeURIComponent(token)}`, duration, retainer);
  const sent = await sendAndLog({ template: "stage3_invite", to: claimed.email, creatorId: claimed.id, ...mail }).catch(() => ({ status: "failed" }));
  return { emailSent: sent.status === "sent" || sent.status === "logged", email: claimed.email };
}

type GiftOrderRow = {
  id: string;
  creator_id: string;
  stage: string;
  product_id: string;
  product_title: string;
  shopify_variant_id: string | null;
  shopify_draft_id: string | null;
  shopify_order_ref: string | null;
  shopify_order_id: string | null;
  status: string;
  shipping_address: string | null;
  variant_title: string | null;
  bag_json: string | null;
};

export async function approveGiftOrder(orderId: string): Promise<void> {
  const order = await sqlOne<GiftOrderRow>("select * from gift_orders where id = $1", [orderId]);
  if (!order) throw new Error("Gift order not found");
  if (order.status === GIFT_PLACED || order.status === "shipped" || order.status === "delivered") {
    throw new Error("This gift order is already approved.");
  }
  if (order.status === GIFT_DECLINED) throw new Error("This gift order was declined.");
  if (order.status === "cancelled") throw new Error("This gift order was cancelled.");
  if (order.status !== GIFT_PENDING && order.status !== GIFT_HELD && order.status !== GIFT_APPROVING) {
    throw new Error("This gift order is not awaiting approval.");
  }

  const claimed = await sqlOne<{ id: string }>(
    `update gift_orders set status = $2
     where id = $1 and status in ($3, $4, $5) and shopify_order_ref is null
     returning id`,
    [orderId, GIFT_APPROVING, GIFT_PENDING, GIFT_HELD, GIFT_APPROVING],
  );
  if (!claimed) throw new Error("This gift order is already being approved. Place it on hold, then approve again if the previous attempt did not finish.");

  const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [order.creator_id]);
  if (!creator) {
    await sql("update gift_orders set status = $2 where id = $1", [orderId, GIFT_PENDING]);
    throw new Error("Creator not found");
  }

  try {
    const catalog = await loadCatalog();
    const bag =
      order.stage === "s1"
        ? parseStage1Bag(order.bag_json).length > 0
          ? parseStage1Bag(order.bag_json)
          : parseStage1Bag(creator.stage1_bag_json).length > 0
            ? parseStage1Bag(creator.stage1_bag_json)
            : bagFromLegacy({
                productId: order.product_id,
                productTitle: order.product_title,
                variantId: order.shopify_variant_id,
                variantTitle: order.variant_title,
                shopifyVariantId: order.shopify_variant_id,
              })
        : [];
    const product = await resolveProduct(order.product_id);
    if (!product && bag.length === 0) throw new Error("That gift piece is no longer available.");
    const lineItems =
      order.stage === "s1" && bag.length > 0
        ? bag.map((item) => {
            const live = catalog.products.find((entry) => entry.id === item.productId);
            if (!live) throw new Error(`${item.productTitle} is no longer available.`);
            return { product: live, variantId: item.shopifyVariantId, quantity: item.quantity || 1 };
          })
        : undefined;
    if (order.stage === "s1" && (!lineItems || lineItems.length === 0) && !product) {
      throw new Error("That gift piece is no longer available.");
    }
    const shopify = await createGiftDraftOrder({
      email: creator.email,
      name: creator.full_name,
      address: order.shipping_address || creator.address_line || "",
      country: creator.country,
      product: product || lineItems![0].product,
      variantId: order.shopify_variant_id,
      lineItems,
      stage: order.stage === "s2" ? "s2" : "s1",
      handle: creator.handle || creator.instagram,
      existingDraftId: order.shopify_draft_id,
      note: `MVP Creators Club ${order.stage === "s2" ? "Stage 2" : "Stage 1"} gift for ${creator.full_name}${
        order.stage === "s1" && bag.length > 0 ? ` · ${bagLabel(bag)}` : order.variant_title ? ` · ${order.variant_title}` : ""
      }`,
      adminApproved: true,
    });
    if (shopify.mode === "shopify" && !shopify.orderId) {
      throw new Error("The Shopify gift order is still a draft and was not confirmed.");
    }
    await sql(
      `update gift_orders
       set status = $2, shopify_draft_id = $3, shopify_order_ref = $4, shopify_order_id = $5, mode = $6
       where id = $1`,
      [orderId, GIFT_PLACED, shopify.draftId, shopify.ref, shopify.orderId, shopify.mode],
    );
  } catch (error) {
    if (error instanceof GiftOrderIncompleteError && error.draftId) {
      await sql("update gift_orders set status = $2, shopify_draft_id = $3 where id = $1", [orderId, GIFT_APPROVING, error.draftId]);
    } else {
      await sql("update gift_orders set status = $2 where id = $1 and status = $3", [orderId, GIFT_PENDING, GIFT_APPROVING]);
    }
    throw error;
  }
}

export async function markGiftOrderCancelledFromShopify(payload: Record<string, unknown>): Promise<void> {
  const gid = typeof payload.admin_graphql_api_id === "string" ? payload.admin_graphql_api_id : "";
  const numeric = payload.id != null ? String(payload.id) : "";
  const name = typeof payload.name === "string" ? payload.name : "";
  const order = await sqlOne<{ id: string }>(
    `select id from gift_orders
     where (shopify_order_id is not null and (shopify_order_id = $1 or shopify_order_id = $2))
        or (shopify_order_ref is not null and shopify_order_ref = $3)
     limit 1`,
    [gid || `gid://shopify/Order/${numeric}`, numeric ? `gid://shopify/Order/${numeric}` : gid, name],
  );
  if (!order) return;
  await sql(
    `update gift_orders set status = 'cancelled'
     where id = $1 and status in ('placed', 'shipped', 'approving')`,
    [order.id],
  );
}

export async function holdGiftOrder(orderId: string): Promise<void> {
  const updated = await sqlOne<{ id: string }>(
    `update gift_orders set status = $2
     where id = $1 and status in ($3, $4)
     returning id`,
    [orderId, GIFT_HELD, GIFT_PENDING, GIFT_APPROVING],
  );
  if (!updated) throw new Error("Only a pending gift order can be placed on hold.");
}

export async function declineGiftOrder(orderId: string): Promise<void> {
  const updated = await sqlOne<{ id: string }>(
    `update gift_orders set status = $2
     where id = $1 and status in ($3, $4, $5)
     returning id`,
    [orderId, GIFT_DECLINED, GIFT_PENDING, GIFT_HELD, GIFT_APPROVING],
  );
  if (!updated) throw new Error("Only a pending or held gift order can be declined.");
}

function storedFulfillments(value: unknown): StoredFulfillment[] {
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

export async function markGiftDelivered(orderId: string, origin?: string): Promise<void> {
  const order = await sqlOne<{ id: string; status: string; fulfillments_json: unknown }>(
    "select id, status, fulfillments_json from gift_orders where id = $1",
    [orderId],
  );
  if (!order) throw new Error("Gift order not found");
  if (order.status === "delivered") return;
  if (!giftCanFulfil(order.status)) {
    throw new Error("Approve this gift order before marking it delivered.");
  }
  const deliveredAt = new Date().toISOString();
  const fulfillments = storedFulfillments(order.fulfillments_json).map((item) => ({
    ...item,
    displayStatus: "DELIVERED",
    deliveredAt: item.deliveredAt || deliveredAt,
  }));
  const updated = await sqlOne<{ id: string }>(
    `update gift_orders
     set status = 'delivered',
         delivered_at = now(),
         fulfillments_json = case when $2::jsonb is null then fulfillments_json else $2::jsonb end
     where id = $1 and status <> 'delivered'
     returning id`,
    [orderId, fulfillments.length ? JSON.stringify(fulfillments) : null],
  );
  if (!updated) return;
  const { sendKitDeliveredEmail } = await import("./creator-mail");
  await sendKitDeliveredEmail(orderId, origin || "").catch(() => undefined);
}

export async function markDispatched(orderId: string, tracking: string, origin?: string): Promise<void> {
  const order = await sqlOne<{ id: string; creator_id: string; product_title: string; variant_title: string | null; stage: string; status: string }>(
    "select id, creator_id, product_title, variant_title, stage, status from gift_orders where id = $1",
    [orderId],
  );
  if (!order) throw new Error("Gift order not found");
  if (!giftCanFulfil(order.status)) {
    throw new Error("Approve this gift order before marking it dispatched.");
  }
  const trackingNumber = tracking === "TRACKING-PENDING" ? "" : tracking;
  const shipped = await sqlOne<{ id: string }>(
    `update gift_orders
     set status = 'shipped', tracking_number = coalesce($2, tracking_number), shipped_at = coalesce(shipped_at, now())
     where id = $1 and status = 'placed'
     returning id`,
    [orderId, trackingNumber || null],
  );
  if (!shipped && order.status === "shipped" && trackingNumber) {
    await sql("update gift_orders set tracking_number = $2 where id = $1 and status = 'shipped'", [orderId, trackingNumber]);
  }
  if (shipped && (order.stage === "s1" || order.stage === "s2")) {
    const creator = await sqlOne<CreatorRow>("select * from creators where id = $1", [order.creator_id]);
    if (creator) {
      const mail = kitDispatchedEmail(
        creator.full_name,
        giftLabel(order.product_title, order.variant_title),
        trackingNumber ? `Tracking: ${trackingNumber}` : "Tracking will follow from the warehouse.",
        sportLabelList(creator.sports || []),
        origin,
        order.stage === "s2" ? "s2" : "s1",
      );
      await sendAndLog({ template: "kit_dispatched", to: creator.email, creatorId: creator.id, ...mail }).catch(() => undefined);
    }
  }
}
