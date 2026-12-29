import { isRegion, isSport, sportLabelList } from "./catalog";
import {
  bagLabel,
  resolveStage1BagItems,
  validateStage1Bag,
  type Stage1BagInput,
} from "./creator-bag";
import { sql, sqlOne } from "./db";
import { sendAndLog } from "./email";
import { cleanMultiline, cleanText, isEmail } from "./http";
import { newId } from "./ids";
import { isAdminEmail } from "./admin-emails";
import { adminNotificationEmail } from "./admin-notify";
import { adminPingEmail, applicationReceivedEmail } from "./mail-templates";
import { loadCatalog } from "./shopify";

export type ApplicationInput = {
  name: string;
  email: string;
  country: string;
  sports: string[];
  instagram: string;
  tiktok: string;
  youtube: string;
  links: string;
  notes: string;
  address: string;
  termsAccepted: boolean;
  bagInputs: Stage1BagInput[];
};

export function parseApplicationBody(body: Record<string, unknown> | null): ApplicationInput | { error: string } {
  if (!body) return { error: "Please complete the application form." };
  const sports = Array.isArray(body.sports) ? body.sports.map((s) => cleanText(s, 20)).filter(Boolean) : [];
  const rawItems = Array.isArray(body.items) ? (body.items as Stage1BagInput[]) : [];
  const productId = cleanText(body.product_id, 120);
  const variantId = cleanText(body.variant_id, 180);
  const bagInputs =
    rawItems.length > 0
      ? rawItems.map((item) => ({
          productId: cleanText(item?.productId, 120),
          variantId: cleanText(item?.variantId, 180),
          quantity: Number(item?.quantity) || 1,
        }))
      : productId
        ? [{ productId, variantId }]
        : [];
  return {
    name: cleanText(body.name, 120),
    email: cleanText(body.email, 180).toLowerCase(),
    country: cleanText(body.country, 8).toUpperCase(),
    sports,
    instagram: cleanText(body.instagram, 80),
    tiktok: cleanText(body.tiktok, 80),
    youtube: cleanText(body.youtube, 80),
    links: cleanMultiline(body.links, 2000),
    notes: cleanMultiline(body.notes, 2000),
    address: cleanText(body.address, 300),
    termsAccepted: body.termsAccepted === true,
    bagInputs,
  };
}

export async function saveApplication(
  input: ApplicationInput,
  options: { sendEmails: boolean; origin?: string },
): Promise<{ id: string } | { error: string }> {
  if (!input.name || !isEmail(input.email)) return { error: "Please enter your name and email." };
  if (isAdminEmail(input.email)) return { error: "Please use a creator email address for this application." };
  if (!isRegion(input.country)) {
    return { error: "Stage 1 is currently open to creators in the United States, Australia, and Canada." };
  }
  if (input.sports.length === 0) return { error: "Please choose at least one sport." };
  if (input.sports.some((sport) => !isSport(sport))) {
    return { error: "Please choose sports from Golf, Boxing & MMA, Racquet Sports, or Lifestyle." };
  }
  if (!input.instagram && !input.tiktok && !input.youtube) {
    return { error: "Please add at least one Instagram, TikTok, or YouTube handle." };
  }
  if (!input.termsAccepted) return { error: "Please read and agree to the MVP Creators Club Terms & Conditions." };

  let firstProductId: string | null = null;
  let label: string | null = null;
  let firstVariantId: string | null = null;
  let firstVariantTitle: string | null = null;
  let firstVariantOptions = "{}";
  let firstShopifyVariantId: string | null = null;
  let bagJson: string | null = null;

  if (input.bagInputs.length > 0) {
    const catalog = await loadCatalog();
    const resolved = resolveStage1BagItems(catalog.products, input.bagInputs);
    if (resolved.error) return { error: resolved.error };
    const valid = validateStage1Bag(resolved.items, catalog.products, input.country);
    if (!valid.ok) return { error: valid.error };
    const first = resolved.items[0];
    firstProductId = first.productId;
    label = bagLabel(resolved.items);
    firstVariantId = first.variantId;
    firstVariantTitle = first.variantTitle;
    firstVariantOptions = JSON.stringify(first.variantOptions || {});
    firstShopifyVariantId = first.shopifyVariantId;
    bagJson = JSON.stringify(resolved.items);
  }

  const existing = await sqlOne<{ id: string }>("select id from creators where email = $1", [input.email]);
  if (existing) return { error: "An application with this email is already on file." };

  const id = newId("cr");
  await sql(
    `insert into creators (
      id, email, full_name, sports, instagram, tiktok, youtube, content_links, notes,
      address_line, country, stage, stage1_product_id, stage1_product_title,
      stage1_variant_id, stage1_variant_title, stage1_variant_options, stage1_shopify_variant_id,
      stage1_bag_json, terms_accepted_at, handle, location_label
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12,$13,$14,$15,$16,$17,$18,now(),$19,$20)`,
    [
      id,
      input.email,
      input.name,
      input.sports,
      input.instagram || null,
      input.tiktok || null,
      input.youtube || null,
      input.links || null,
      input.notes || null,
      input.address || "",
      input.country,
      firstProductId,
      label,
      firstVariantId,
      firstVariantTitle,
      firstVariantOptions,
      firstShopifyVariantId,
      bagJson,
      input.instagram || input.tiktok || input.youtube,
      input.country,
    ],
  );

  if (options.sendEmails) {
    const origin = options.origin || "";
    const received = applicationReceivedEmail(
      input.name,
      origin,
      sportLabelList(input.sports),
      label || "Choose your Creator Pack in the Creator Hub",
    );
    await sendAndLog({ template: "application_received", to: input.email, creatorId: id, ...received });
    const ping = adminPingEmail({
      name: input.name,
      email: input.email,
      country: input.country,
      sports: sportLabelList(input.sports),
      product: label || "Choose your Creator Pack in the Creator Hub",
      reviewUrl: `${origin}/admin?review=${encodeURIComponent(id)}`,
      instagram: input.instagram || null,
      tiktok: input.tiktok || null,
      youtube: input.youtube || null,
    });
    await sendAndLog({ template: "admin_application_ping", to: adminNotificationEmail(), creatorId: id, ...ping });
  }

  return { id };
}
