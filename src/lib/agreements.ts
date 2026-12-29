import { agreementConsent, agreementTitle, type AgreementKind } from "./agreement-consent";
import { escapeHtml } from "./http";

export type { AgreementKind };
export { agreementTitle };

export const AGREEMENT_CONSENT = agreementConsent("stage1");

export const TEST_CREATOR_EMAIL = "josh+test@themvp.co.nz";

export const PAID_PARTNERSHIP_LINE =
  "Our top creators may be invited into a paid partnership with MVP through the Paid Ambassador Program, with 3–6 month paid contracts for content creation.";

export function readableAgreementDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-NZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function agreementHtml(input: {
  kind: AgreementKind;
  reference: string;
  creatorName: string;
  email: string;
  sports: string;
  productTitle?: string | null;
  durationMonths?: number | null;
  retainerTerms?: string | null;
  signedName?: string | null;
  signedAt?: string | null;
  signedIp?: string | null;
  consentText?: string | null;
}): string {
  const name = escapeHtml(input.creatorName);
  const email = escapeHtml(input.email);
  const sports = escapeHtml(input.sports);
  const product = escapeHtml(input.productTitle || "Chosen in the Creator Hub after signing");
  const ref = escapeHtml(input.reference);
  const signedDate = escapeHtml(readableAgreementDate(input.signedAt));
  const signed = input.signedName
    ? `<p><strong>Signed electronically by</strong> ${escapeHtml(input.signedName)} on ${signedDate}${input.signedIp ? ` · IP ${escapeHtml(input.signedIp)}` : ""}.</p>
       <p>${escapeHtml(input.consentText || agreementConsent(input.kind))}</p>`
    : `<p><em>Awaiting electronic signature.</em></p>`;

  const stage1 = `
    <h2>Our partnership</h2>
    <p>MVP provides the Creator Kit and a 15% share of sales through your code. ${escapeHtml(PAID_PARTNERSHIP_LINE)} Any invitation is at MVP's discretion. You provide original content under the licence below.</p>
    <p>This MVP Creator Partnership Agreement and Terms &amp; Conditions is between Modest Vintage Player Limited ("MVP") and ${name} (${email}).</p>
    <p>Sport(s): ${sports}. The Stage 1 Creator Kit is chosen in the Creator Hub after this agreement is signed.</p>
    <p>The Stage 1 Creator Kit may include any mix of eligible items totalling US$250 RRP or under. Mix-and-match is allowed across Golf, Boxing &amp; MMA, Racquet Sports, Heritage Leather Balls, and Lifestyle, including more than one of the same piece.</p>
    <h2>Application and good faith</h2>
    <p>The MVP Creators Club is an invite and application-reviewed program for genuine athletes and creators in the United States, Australia, and Canada. Submitting an application does not guarantee a place. Modest Vintage Player Limited approves or declines every application at its sole discretion.</p>
    <h2>Stage 1 deliverables</h2>
    <p>Within 45 days of receiving the Creator Kit, the creator will upload at least 5 unique stills of the product in use, plus at least one video of at least 30 seconds featuring the kit, such as an unboxing, first use or any of the content ideas in the Creator Hub. The creator may submit additional content, and that additional content falls under the same content licence. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays. A public social post is not required. Sharing the 10% follower code is optional and earns 15% commission on resulting orders.</p>
    <h2>Resale and missed content</h2>
    <p>Creator Kit pieces are strictly for personal athletic and content use. They may not be resold, auctioned, or transferred. Failing to deliver Stage 1 content in good faith results in permanent removal from the MVP Creators Club and ineligibility for Stage 2 bags, 3–6 month paid contracts for content creation, or future drops.</p>
    <h2>Commercial terms</h2>
    <p>Followers receive 10% off with the creator's personal code. The creator earns 15% commission on the net product subtotal of orders placed with that code, excluding shipping and tax. Commissions are held for 30 days and paid monthly to the PayPal or Wise email saved in the Creator Hub. Self-referrals, coupon-aggregator posting, and paid search bidding on MVP brand terms are not permitted. There is no exclusivity and there are no product protection clauses.</p>
    <h2>Content licence</h2>
    <p>MVP receives an indefinite licence for organic and website use of supplied content, and a 12-month licence for paid advertising. Gifted posts should be marked #ad or #gifted.</p>
    <h2>Paid ad feature bonus</h2>
    <p>You receive a one-off US$200 cash bonus when a piece of your content graduates from ad testing into a scaled MVP paid ad campaign. The bonus applies only once that piece of content scales past US$1,000 in paid ad spend. It does not apply to organic social or website use, or to initial ad testing.</p>
    <h2>MVP Creators Club</h2>
    <p>Approved creators receive early access to new drops and limited small-batch releases before the public, and eligibility for Quarterly Creator Spotlights on MVP's Instagram and Journal.</p>
    <h2>Progression</h2>
    <p>Stage 1 is the Creator Kit and your follower code. After Stage 1 content is complete, MVP may invite you to Stage 2, which includes Golf Bags and Heavy Punching Bags. Stage 2 is invite-only and at MVP's discretion. Completing Stage 1 does not guarantee a Stage 2 invitation.</p>
    <h2>Acceptance</h2>
    <p>Signing this agreement electronically, by typing a full legal name, is a binding agreement between the creator and Modest Vintage Player Limited.</p>
  `;

  const stage2 = `
    <p>This Stage 2 Creator Kit Addendum is between Modest Vintage Player Limited ("MVP") and ${name} (${email}).</p>
    <p>Stage 2 piece: ${product}.</p>
    <p>Stage 2 unlocks larger-value pieces, including Golf Bags and Heavy Punching Bags, after Stage 1 completion and an MVP invite.</p>
    <h2>Stage 2 deliverables</h2>
    <p>Within 45 days of receiving the Stage 2 pieces, the creator will upload at least 5 unique images, publish 1 tagged social post, and upload at least one video of at least 30 seconds featuring the kit, such as an unboxing, first use or any of the content ideas in the Creator Hub. The creator may submit additional content, and that additional content falls under the same content licence. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays.</p>
    <p>Commercial terms remain 15% creator commission and 10% off for followers. Content licence remains indefinite for organic and website use, and 12 months for paid advertising. There is no exclusivity and there are no product protection clauses.</p>
    <p>The one-off US$200 paid ad feature bonus continues to apply only when a piece of content scales past US$1,000 in paid ad spend, not for organic use or initial ad testing. MVP Creators Club perks continue.</p>
    <h2>Acceptance</h2>
    <p>Signing this agreement electronically, by typing a full legal name, is a binding agreement between the creator and Modest Vintage Player Limited.</p>
  `;

  const paid = `
    <p>This Paid Ambassador Program Agreement is between Modest Vintage Player Limited ("MVP") and ${name} (${email}).</p>
    <p>Duration: ${escapeHtml(String(input.durationMonths || 3))} months.</p>
    <p>Contract terms: ${escapeHtml(input.retainerTerms || "As agreed in writing with MVP.")}</p>
    <p>The paid program is invite-only 3–6 month paid contracts for content creation, offered at MVP's discretion to standout creators. Commission, follower discount, and content licence terms from the Stage 1 agreement continue unless these contract terms say otherwise. There is no exclusivity and there are no product protection clauses unless expressly written into the contract terms.</p>
    <p>The one-off US$200 paid ad feature bonus continues to apply only when a piece of content scales past US$1,000 in paid ad spend, not for organic use or initial ad testing. MVP Creators Club perks continue.</p>
    <h2>Acceptance</h2>
    <p>Signing this agreement electronically, by typing a full legal name, is a binding agreement between the creator and Modest Vintage Player Limited.</p>
  `;

  const body = input.kind === "stage1" ? stage1 : input.kind === "stage2" ? stage2 : paid;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(agreementTitle(input.kind))} · ${ref}</title>
<style>
  body{margin:0;background:#FAF8F2;color:#1E2A20;font-family:Georgia,serif;line-height:1.6}
  main{max-width:760px;margin:32px auto;padding:0 20px 48px}
  h1,h2{color:#013308;font-weight:500}
  .eyebrow{letter-spacing:.2em;text-transform:uppercase;color:#B0905C;font-family:Arial,sans-serif;font-size:12px}
  p,li{font-size:16px}
</style></head>
<body><main>
  <p class="eyebrow">Modest Vintage Player Limited · MVP Creators Club</p>
  <h1>${escapeHtml(agreementTitle(input.kind))}</h1>
  <p>Reference ${ref}</p>
  ${body}
  ${signed}
</main></body></html>`;
}

export function agreementInnerHtml(html: string): string {
  const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/i)?.[1] || html;
  return main
    .replace(/<p class="eyebrow">[\s\S]*?<\/p>/i, "")
    .replace(/<h1>[\s\S]*?<\/h1>/i, "")
    .trim();
}

export function agreementPlainText(html: string): string {
  return agreementInnerHtml(html)
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h2|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
