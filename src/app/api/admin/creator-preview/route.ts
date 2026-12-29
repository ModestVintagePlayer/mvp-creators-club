import { currentAdmin } from "@/lib/auth";
import { agreementHtml, agreementTitle, TEST_CREATOR_EMAIL } from "@/lib/agreements";
import { sportLabelList } from "@/lib/catalog";
import { sqlOne } from "@/lib/db";
import { referralLink } from "@/lib/discounts";
import { bad, json, publicOrigin } from "@/lib/http";
import { applicationApprovedEmail } from "@/lib/mail-templates";
import { loadCatalog } from "@/lib/shopify";

export const dynamic = "force-dynamic";

const SAMPLE = {
  id: "preview_sample",
  full_name: "Alex Rivera",
  email: "alex.preview@example.com",
  stage: "s1",
  country: "US",
  sports: ["golf"],
  address_line: "1200 Sunset Boulevard",
  city: "Los Angeles",
  region: "CA",
  postcode: "90026",
  discount_code: "ALEX10",
};

function previewPublicOrigin(request: Request): string {
  const origin = publicOrigin(request);
  const production = process.env.NODE_ENV === "production" || process.env.RENDER === "true";
  try {
    const host = new URL(origin).hostname;
    if (production && (host === "localhost" || host === "127.0.0.1")) {
      return "https://creators.modestvintageplayer.com";
    }
  } catch {
    if (production) return "https://creators.modestvintageplayer.com";
  }
  return origin;
}

export async function GET(request: Request) {
  if (!(await currentAdmin())) return bad("Admin sign-in required.", 401);

  const testCreator = await sqlOne<{
    full_name: string;
    email: string;
    sports: string[];
    country: string;
    address_line: string | null;
    city: string | null;
    region: string | null;
    postcode: string | null;
  }>(
    "select full_name, email, sports, country, address_line, city, region, postcode from creators where lower(email) = $1",
    [TEST_CREATOR_EMAIL],
  ).catch(() => null);

  const creator = {
    ...SAMPLE,
    full_name: testCreator?.full_name?.trim() || SAMPLE.full_name,
    email: testCreator?.email?.trim() || SAMPLE.email,
    sports: testCreator?.sports?.length ? testCreator.sports : SAMPLE.sports,
    country: testCreator?.country || SAMPLE.country,
    address_line: testCreator?.address_line || SAMPLE.address_line,
    city: testCreator?.city || SAMPLE.city,
    region: testCreator?.region || SAMPLE.region,
    postcode: testCreator?.postcode || SAMPLE.postcode,
  };

  const origin = previewPublicOrigin(request);
  const hubUrl = `${origin}/hub?preview=agreement`;
  const email = applicationApprovedEmail(creator.full_name, hubUrl, sportLabelList(creator.sports));
  const catalog = await loadCatalog();

  return json({
    creator: {
      ...creator,
      stage1_product_id: null,
      stage1_product_title: null,
      stage1_variant_id: null,
      stage1_variant_title: null,
      stage1_variant_options: null,
      stage1_bag_json: null,
      paid_duration_months: null,
      paid_retainer_terms: null,
      discount_status: "mock",
      referral_link: referralLink(creator.discount_code),
      payout_method: null,
      payout_email: null,
    },
    catalog: catalog.products,
    agreementTitle: agreementTitle("stage1"),
    agreementHtml: agreementHtml({
      kind: "stage1",
      reference: "PREVIEW",
      creatorName: creator.full_name,
      email: creator.email,
      sports: sportLabelList(creator.sports),
      productTitle: "Chosen in the Creator Hub after signing",
    }),
    acceptanceSubject: email.subject,
    acceptanceHtml: email.html,
  });
}
