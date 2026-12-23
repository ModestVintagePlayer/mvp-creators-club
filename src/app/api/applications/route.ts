import { isRegion, sportLabelList } from "@/lib/catalog";
import {
  bagLabel,
  resolveStage1BagItems,
  validateStage1Bag,
  type Stage1BagInput,
} from "@/lib/creator-bag";
import { sql, sqlOne } from "@/lib/db";
import { sendAndLog } from "@/lib/email";
import { assertSameOrigin, bad, cleanMultiline, cleanText, clientIp, isEmail, json, publicOrigin } from "@/lib/http";
import { newId } from "@/lib/ids";
import { isAdminEmail } from "@/lib/admin-emails";
import { adminNotificationEmail } from "@/lib/admin-notify";
import { adminPingEmail, applicationReceivedEmail } from "@/lib/mail-templates";
import { takeRateLimit } from "@/lib/rate-limit";
import { loadCatalog } from "@/lib/shopify";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;

  const ip = clientIp(request);
  const hour = 60 * 60 * 1000;
  const ipAllowed =
    (await takeRateLimit(`application:ip:${ip}`, 6, hour)) &&
    (await takeRateLimit("application:global", 40, hour));
  if (!ipAllowed) return bad("Please wait before sending another application.", 429);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("Please complete the application form.");

  const name = cleanText(body.name, 120);
  const email = cleanText(body.email, 180).toLowerCase();
  const address = cleanText(body.address, 300);
  const country = cleanText(body.country, 8).toUpperCase();
  const notes = cleanMultiline(body.notes, 2000);
  const links = cleanMultiline(body.links, 2000);
  const instagram = cleanText(body.instagram, 80);
  const tiktok = cleanText(body.tiktok, 80);
  const youtube = cleanText(body.youtube, 80);
  const productId = cleanText(body.product_id, 120);
  const variantId = cleanText(body.variant_id, 180);
  const termsAccepted = body.termsAccepted === true;
  const sports = Array.isArray(body.sports) ? body.sports.map((s) => cleanText(s, 20)).filter(Boolean) : [];
  const rawItems = Array.isArray(body.items) ? (body.items as Stage1BagInput[]) : [];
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

  if (!name || !isEmail(email) || !address) return bad("Please enter your name, email, and shipping address.");
  if (isAdminEmail(email)) return bad("Please use a creator email address for this application.");
  if (!isRegion(country)) return bad("Stage 1 is currently open to creators in the United States, Australia, and Canada.");
  if (sports.length === 0) return bad("Please choose at least one sport.");
  if (!instagram && !tiktok && !youtube) return bad("Please add at least one Instagram, TikTok, or YouTube handle.");
  if (bagInputs.length === 0) return bad("Please add at least one Stage 1 Creator Bag item to your application.");
  if (!termsAccepted) return bad("Please read and agree to the MVP Creators Club Terms & Conditions.");

  const emailAllowed =
    (await takeRateLimit(`application:email-cooldown:${email}`, 1, 20_000)) &&
    (await takeRateLimit(`application:email:${email}`, 3, hour));
  if (!emailAllowed) return bad("Please wait a moment before submitting again.", 429);

  const catalog = await loadCatalog();
  const resolved = resolveStage1BagItems(catalog.products, bagInputs);
  if (resolved.error) return bad(resolved.error);
  const valid = validateStage1Bag(resolved.items, catalog.products, country);
  if (!valid.ok) return bad(valid.error);

  const existing = await sqlOne<{ id: string; stage: string }>("select id, stage from creators where email = $1", [email]);
  if (existing) return bad("An application with this email is already on file.");

  const id = newId("cr");
  const first = resolved.items[0];
  const label = bagLabel(resolved.items);
  await sql(
    `insert into creators (
      id, email, full_name, sports, instagram, tiktok, youtube, content_links, notes,
      address_line, country, stage, stage1_product_id, stage1_product_title,
      stage1_variant_id, stage1_variant_title, stage1_variant_options, stage1_shopify_variant_id,
      stage1_bag_json, terms_accepted_at, handle, location_label
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12,$13,$14,$15,$16,$17,$18,now(),$19,$20)`,
    [
      id,
      email,
      name,
      sports,
      instagram || null,
      tiktok || null,
      youtube || null,
      links || null,
      notes || null,
      address,
      country,
      first.productId,
      label,
      first.variantId,
      first.variantTitle,
      JSON.stringify(first.variantOptions || {}),
      first.shopifyVariantId,
      JSON.stringify(resolved.items),
      instagram || tiktok || youtube,
      country,
    ],
  );

  const origin = publicOrigin(request);
  const received = applicationReceivedEmail(name, origin, sportLabelList(sports), label);
  await sendAndLog({ template: "application_received", to: email, creatorId: id, ...received });
  const ping = adminPingEmail({
    name,
    email,
    country,
    sports: sportLabelList(sports),
    product: label,
    reviewUrl: `${origin}/admin?review=${encodeURIComponent(id)}`,
    instagram: instagram || null,
    tiktok: tiktok || null,
    youtube: youtube || null,
  });
  await sendAndLog({ template: "admin_application_ping", to: adminNotificationEmail(), creatorId: id, ...ping });

  return json({ ok: true, id });
}
