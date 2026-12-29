import { readFile } from "node:fs/promises";
import path from "node:path";
import { agreementHtml, agreementTitle } from "./agreements";
import { rawSql } from "./db";

const DEMO_CREATOR_IDS = ["cr_maya", "cr_noah", "cr_alex", "cr_priya", "cr_jordan"];

function productionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || process.env.RENDER === "true" || Boolean(process.env.CURSOR_APP_ID?.trim());
}

export async function cleanupExampleSeedData(): Promise<void> {
  if (!productionRuntime() || process.env.SEED_DEMO === "1") return;
  const demo = await rawSql<{ id: string }>(
    `select id from creators
     where id = any($1::text[])
       and email like '%@example.com'`,
    [DEMO_CREATOR_IDS],
  );
  if (demo.length === 0) return;
  const ids = demo.map((row) => row.id);
  const uploads = await rawSql<{ id: string; asset_path: string | null }>(
    "select id, asset_path from content_uploads where creator_id = any($1::text[])",
    [ids],
  );
  const { unlink } = await import("node:fs/promises");
  for (const upload of uploads) {
    if (!upload.asset_path) continue;
    await unlink(upload.asset_path).catch(() => undefined);
  }
  await rawSql("delete from email_log where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from content_uploads where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from gift_orders where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from contracts where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from magic_links where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from sessions where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from affiliate_orders where creator_id = any($1::text[])", [ids]);
  await rawSql("delete from payouts where creator_id = any($1::text[])", [ids]);
  await rawSql(
    `delete from creators
     where id = any($1::text[])
       and email like '%@example.com'`,
    [ids],
  );
}

export async function seedIfEmpty(): Promise<void> {
  const allowSeed = process.env.SEED_DEMO === "1" || process.env.NODE_ENV !== "production";
  if (!allowSeed) return;
  const rows = await rawSql<{ count: string }>("select count(*)::text as count from creators");
  if (Number(rows[0]?.count || 0) > 0) return;

  await insertCreator({
    id: "cr_maya",
    email: "maya.ellison@example.com",
    name: "Maya Ellison",
    sports: ["golf"],
    instagram: "@maya.ellison",
    country: "US",
    address: "418 Ocean Avenue, Santa Monica, CA 90401",
    location: "Santa Monica, US",
    stage: "pending",
    productId: "golf-wool-knit-covers-set-cream-brown",
    productTitle: "Cream / Brown Wool Knit Golf Covers Set",
    notes: "Happy to shoot golf glove and covers content on course.",
  });

  await insertCreator({
    id: "cr_noah",
    email: "noah.patel@example.com",
    name: "Noah Patel",
    sports: ["boxing"],
    instagram: "@noah.patel",
    country: "CA",
    address: "88 King Street West, Toronto, ON M5H 1A1",
    location: "Toronto, CA",
    stage: "pending",
    productId: "box-pro-heritage-brown-boxing-gloves-strap-up",
    productTitle: "PRO Heritage Brown Leather Boxing Gloves (Strap Up)",
    notes: "Training footage from a downtown boxing gym.",
  });

  await insertCreator({
    id: "cr_alex",
    email: "alex.chen@example.com",
    name: "Alex Chen",
    sports: ["golf"],
    instagram: "@alex.chen",
    country: "US",
    address: "1200 Sunset Boulevard, Los Angeles, CA 90026",
    location: "Los Angeles, US",
    stage: "s1",
    productId: "golf-heritage-leather-scorecard-holder",
    productTitle: "Heritage Leather Golf Scorecard Holder",
    approved: true,
  });

  await insertCreator({
    id: "cr_priya",
    email: "priya.shah@example.com",
    name: "Priya Shah",
    sports: ["boxing"],
    instagram: "@priya.shah",
    country: "AU",
    address: "22 Gertrude Street, Fitzroy VIC 3065",
    location: "Melbourne, AU",
    stage: "s2",
    productId: "box-pro-cream-brown-boxing-gloves-strap-up",
    productTitle: "PRO Cream / Brown Leather Boxing Gloves (Strap Up)",
    stage2Id: "box-retro-heritage-brown-heavy-punching-bag",
    stage2Title: "RETRO Heritage Brown Leather Heavy Punching Bag",
    approved: true,
  });

  await insertCreator({
    id: "cr_jordan",
    email: "jordan.hale@example.com",
    name: "Jordan Hale",
    sports: ["lifestyle"],
    instagram: "@jordan.hale",
    country: "CA",
    address: "400 Burrard Street, Vancouver, BC V6C 3A6",
    location: "Vancouver, CA",
    stage: "paid",
    productId: "life-heritage-brown-dopp-bag",
    productTitle: "Heritage Brown Leather Dopp Bag",
    approved: true,
    paidMonths: 6,
    paidTerms: "Monthly retainer for lifestyle content across leather football, basketball, and the dopp bag.",
  });

  await rawSql(
    `insert into contracts (id, creator_id, kind, title, reference, status, body_html, signed_name, signed_at, signed_ip, signed_user_agent)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      "ct_alex_s1",
      "cr_alex",
      "stage1",
      agreementTitle("stage1"),
      "MVP-AC-0201",
      "signed",
      agreementHtml({
        kind: "stage1",
        reference: "MVP-AC-0201",
        creatorName: "Alex Chen",
        email: "alex.chen@example.com",
        sports: "Golf",
        productTitle: "Heritage Leather Golf Scorecard Holder",
        signedName: "Alex Chen",
        signedAt: "2026-12-10T18:00:00.000Z",
        signedIp: "203.0.113.10",
      }),
      "Alex Chen",
      "2026-12-10T18:00:00.000Z",
      "203.0.113.10",
      "Seed browser",
    ],
  );

  await rawSql(
    `insert into contracts (id, creator_id, kind, title, reference, status, body_html, signed_name, signed_at)
     values
     ($1,$2,'stage1',$3,'MVP-AC-0188','signed',$4,'Priya Shah','2026-11-02T00:00:00.000Z'),
     ($5,$2,'stage2',$6,'MVP-AC-0188-S2','sent',$7,null,null),
     ($8,$9,'stage1',$3,'MVP-AC-0174','signed',$10,'Jordan Hale','2026-09-08T00:00:00.000Z'),
     ($11,$9,'paid',$12,'MVP-AC-0174-PP','signed',$13,'Jordan Hale','2026-12-01T00:00:00.000Z')`,
    [
      "ct_priya_s1",
      "cr_priya",
      agreementTitle("stage1"),
      agreementHtml({
        kind: "stage1",
        reference: "MVP-AC-0188",
        creatorName: "Priya Shah",
        email: "priya.shah@example.com",
        sports: "Boxing & MMA",
        productTitle: "PRO Cream / Brown Leather Boxing Gloves (Strap Up)",
        signedName: "Priya Shah",
        signedAt: "2026-11-02",
      }),
      "ct_priya_s2",
      agreementTitle("stage2"),
      agreementHtml({
        kind: "stage2",
        reference: "MVP-AC-0188-S2",
        creatorName: "Priya Shah",
        email: "priya.shah@example.com",
        sports: "Boxing & MMA",
        productTitle: "RETRO Heritage Brown Leather Heavy Punching Bag",
      }),
      "ct_jordan_s1",
      "cr_jordan",
      agreementHtml({
        kind: "stage1",
        reference: "MVP-AC-0174",
        creatorName: "Jordan Hale",
        email: "jordan.hale@example.com",
        sports: "Lifestyle",
        productTitle: "Heritage Brown Leather Dopp Bag",
        signedName: "Jordan Hale",
        signedAt: "2026-09-08",
      }),
      "ct_jordan_pp",
      agreementTitle("paid"),
      agreementHtml({
        kind: "paid",
        reference: "MVP-AC-0174-PP",
        creatorName: "Jordan Hale",
        email: "jordan.hale@example.com",
        sports: "Lifestyle",
        durationMonths: 6,
        retainerTerms: "Monthly retainer for lifestyle content across leather football, basketball, and the dopp bag.",
        signedName: "Jordan Hale",
        signedAt: "2026-12-01",
      }),
    ],
  );

  await rawSql(
    `insert into gift_orders (id, creator_id, stage, product_id, product_title, product_image, shopify_order_ref, status, tracking_number, shipping_address, mode, shipped_at, delivered_at)
     values
     ('go_alex','cr_alex','s1','golf-heritage-leather-scorecard-holder','Heritage Leather Golf Scorecard Holder','/assets/pack/golf-heritage-leather-scorecard-holder.jpg','MVP-PREVIEW-4108','delivered','MVPTRACK4108','1200 Sunset Boulevard, Los Angeles, CA 90026','preview','2026-12-12T00:00:00.000Z','2026-12-19T00:00:00.000Z'),
     ('go_priya1','cr_priya','s1','box-pro-cream-brown-boxing-gloves-strap-up','PRO Cream / Brown Leather Boxing Gloves (Strap Up)','/assets/pack/box-pro-cream-brown-boxing-gloves-strap-up.jpg','MVP-PREVIEW-3981','delivered',null,'22 Gertrude Street, Fitzroy VIC 3065','preview','2026-11-04T00:00:00.000Z','2026-11-10T00:00:00.000Z'),
     ('go_priya2','cr_priya','s2','box-retro-heritage-brown-heavy-punching-bag','RETRO Heritage Brown Leather Heavy Punching Bag','/assets/pack/box-retro-heritage-brown-heavy-punching-bag.jpg','MVP-PREVIEW-4210','shipped','AUS99821','22 Gertrude Street, Fitzroy VIC 3065','preview','2026-12-09T00:00:00.000Z',null),
     ('go_jordan','cr_jordan','s1','life-heritage-brown-dopp-bag','Heritage Brown Leather Dopp Bag','/assets/pack/life-heritage-brown-dopp-bag.jpg','MVP-PREVIEW-3712','delivered',null,'400 Burrard Street, Vancouver, BC V6C 3A6','preview','2026-09-12T00:00:00.000Z','2026-09-18T00:00:00.000Z')`,
  );

  await seedAssetUpload({
    id: "up_alex_stills",
    creatorId: "cr_alex",
    kind: "stills",
    title: "Scorecard holder, product-in-use stills",
    filename: "scorecard-stills.jpg",
    asset: "assets/mvp-life-golf-walk-on-course.jpg",
    status: "pending",
  });
  await seedAssetUpload({
    id: "up_alex_video",
    creatorId: "cr_alex",
    kind: "video",
    title: "Walk on course, product-in-use video",
    filename: "course-walk.jpg",
    asset: "assets/mvp-life-golf-carry-cream-bag-course.jpg",
    status: "pending",
  });
  await seedAssetUpload({
    id: "up_priya_stills",
    creatorId: "cr_priya",
    kind: "stills",
    title: "Boxing gloves strap-up stills",
    filename: "strap-up.jpg",
    asset: "assets/mvp-life-boxing-towel-strap-up.jpg",
    status: "approved",
  });

  await rawSql(
    `insert into email_log (id, template, recipient, subject, body_html, body_text, status, provider, creator_id)
     values
     ('eml_seed1','application_received','maya.ellison@example.com','Application received · MVP Creators Club','<p>Sample application received email.</p>','Sample application received email.','logged','log','cr_maya'),
     ('eml_seed2','admin_application_ping','josh@themvp.co.nz','New creator application · Maya Ellison','<p>Sample admin ping.</p>','Sample admin ping.','logged','log','cr_maya')`,
  );
}

async function insertCreator(input: {
  id: string;
  email: string;
  name: string;
  sports: string[];
  instagram: string;
  country: string;
  address: string;
  location: string;
  stage: string;
  productId: string;
  productTitle: string;
  stage2Id?: string;
  stage2Title?: string;
  notes?: string;
  approved?: boolean;
  paidMonths?: number;
  paidTerms?: string;
}): Promise<void> {
  await rawSql(
    `insert into creators (
      id, email, full_name, sports, instagram, address_line, country, stage,
      stage1_product_id, stage1_product_title, stage2_product_id, stage2_product_title,
      notes, handle, location_label, approved_at, paid_duration_months, paid_retainer_terms
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [
      input.id,
      input.email,
      input.name,
      input.sports,
      input.instagram,
      input.address,
      input.country,
      input.stage,
      input.productId,
      input.productTitle,
      input.stage2Id ?? null,
      input.stage2Title ?? null,
      input.notes ?? null,
      input.instagram,
      input.location,
      input.approved ? new Date().toISOString() : null,
      input.paidMonths ?? null,
      input.paidTerms ?? null,
    ],
  );
}

async function seedAssetUpload(input: {
  id: string;
  creatorId: string;
  kind: string;
  title: string;
  filename: string;
  asset: string;
  status: string;
}): Promise<void> {
  const filePath = path.join(process.cwd(), "public", input.asset);
  const bytes = await readFile(filePath);
  await rawSql(
    `insert into content_uploads (
      id, creator_id, stage, kind, title, filename, mime_type, byte_size, storage, asset_path, bytes, status
    ) values ($1,$2,'s1',$3,$4,$5,'image/jpeg',$6,'bytes',null,$7,$8)`,
    [input.id, input.creatorId, input.kind, input.title, input.filename, bytes.length, bytes, input.status],
  );
}
