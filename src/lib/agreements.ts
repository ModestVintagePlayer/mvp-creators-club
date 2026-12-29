import { escapeHtml } from "./http";

export type AgreementKind = "stage1" | "stage2" | "paid";

export function agreementTitle(kind: AgreementKind): string {
  if (kind === "stage1") return "Stage 1 Creator Agreement";
  if (kind === "stage2") return "Stage 2 Pack Unlock Addendum";
  return "Paid Ambassador Program Agreement — 3–6 Months";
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
}): string {
  const name = escapeHtml(input.creatorName);
  const email = escapeHtml(input.email);
  const sports = escapeHtml(input.sports);
  const product = escapeHtml(input.productTitle || "Choose your Creator Pack in the Creator Hub");
  const ref = escapeHtml(input.reference);
  const signed = input.signedName
    ? `<p><strong>Signed electronically by</strong> ${escapeHtml(input.signedName)} on ${escapeHtml(input.signedAt || "")}${input.signedIp ? ` · IP ${escapeHtml(input.signedIp)}` : ""}.</p>`
    : `<p><em>Awaiting electronic signature.</em></p>`;

  const stage1 = `
    <p>This Stage 1 Creator Agreement is between Modest Vintage Player ("MVP") and ${name} (${email}).</p>
    <p>Sport(s): ${sports}. Stage 1 Creator Pack: ${product}.</p>
    <p>The Stage 1 Creator Pack may include any mix of eligible items totalling US$250 RRP or under. Mix-and-match is allowed across Golf, Boxing &amp; MMA, Racquet Sports, Heritage Leather Balls, and Lifestyle, including more than one of the same piece.</p>
    <h2>Stage 1 deliverables</h2>
    <p>Within 45 days of receiving the gifted gear, the creator will upload 5 unique stills of the product in use, plus either 1 unboxing and reaction video or 1 product-in-use video of at least 30 seconds. Files must be clean, with no baked-in text or copyrighted music overlays. A public social post is not required. Sharing the 10% follower code is optional and earns 15% commission on resulting orders.</p>
    <h2>Commercial terms</h2>
    <p>Followers receive 10% off with the creator's personal code. The creator earns 15% commission on every order placed with that code. There is no exclusivity and there are no product protection clauses.</p>
    <h2>Content licence</h2>
    <p>MVP receives an indefinite licence for organic and website use of supplied content, and a 12-month licence for paid advertising. Gifted posts should be marked #ad or #gifted.</p>
    <h2>Paid ad feature bonus</h2>
    <p>You receive a one-off US$200 cash bonus when a piece of your content graduates from ad testing into a scaled MVP paid ad campaign. The bonus applies only once that piece of content scales past US$1,000 in paid ad spend. It does not apply to organic social or website use, or to initial ad testing.</p>
    <h2>MVP Creators Club</h2>
    <p>Approved creators receive early access to new drops and limited small-batch releases before the public, eligibility for Quarterly Creator Spotlights on MVP's Instagram and Journal, and priority fast-track consideration for Stage 2 (Golf Bags and Punching Bags) and Stage 3 3–6 month paid contracts for content creation.</p>
    <h2>Progression</h2>
    <p>Stage 2, including Golf Bags and Heavy Punching Bags, unlocks only by MVP invite after Stage 1 is complete. Stage 3, the Paid Ambassador Program (3–6 months), is invite-only and at MVP's discretion.</p>
  `;

  const stage2 = `
    <p>This Stage 2 Pack Unlock Addendum is between Modest Vintage Player ("MVP") and ${name} (${email}).</p>
    <p>Stage 2 gifted piece: ${product}.</p>
    <p>Stage 2 unlocks larger-value gifts, including Golf Bags and Heavy Punching Bags, after Stage 1 completion and an MVP invite.</p>
    <h2>Stage 2 deliverables</h2>
    <p>Within 45 days of receiving the Stage 2 gear, the creator will upload 5 unique images, publish 1 tagged social post, and upload 1 clean video of at least 30 seconds.</p>
    <p>Commercial terms remain 15% creator commission and 10% off for followers. Content licence remains indefinite for organic and website use, and 12 months for paid advertising. There is no exclusivity and there are no product protection clauses.</p>
    <p>The one-off US$200 paid ad feature bonus continues to apply only when a piece of content scales past US$1,000 in paid ad spend, not for organic use or initial ad testing. MVP Creators Club perks continue.</p>
  `;

  const paid = `
    <p>This Paid Ambassador Program Agreement is between Modest Vintage Player ("MVP") and ${name} (${email}).</p>
    <p>Duration: ${escapeHtml(String(input.durationMonths || 3))} months.</p>
    <p>Contract terms: ${escapeHtml(input.retainerTerms || "As agreed in writing with MVP.")}</p>
    <p>The paid program is invite-only 3–6 month paid contracts for content creation, offered at MVP's discretion to standout creators. Commission, follower discount, and content licence terms from the Stage 1 agreement continue unless these contract terms say otherwise. There is no exclusivity and there are no product protection clauses unless expressly written into the contract terms.</p>
    <p>The one-off US$200 paid ad feature bonus continues to apply only when a piece of content scales past US$1,000 in paid ad spend, not for organic use or initial ad testing. MVP Creators Club perks continue.</p>
  `;

  const body = input.kind === "stage1" ? stage1 : input.kind === "stage2" ? stage2 : paid;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(agreementTitle(input.kind))} · ${ref}</title>
<style>
  body{margin:0;background:#FAF8F2;color:#1E2A20;font-family:Georgia,serif;line-height:1.6}
  main{max-width:760px;margin:48px auto;padding:0 24px 64px}
  h1,h2{color:#013308;font-weight:500}
  .eyebrow{letter-spacing:.2em;text-transform:uppercase;color:#B0905C;font-family:Arial,sans-serif;font-size:12px}
  p,li{font-size:16px}
</style></head>
<body><main>
  <p class="eyebrow">Modest Vintage Player · MVP Creators Club</p>
  <h1>${escapeHtml(agreementTitle(input.kind))}</h1>
  <p>Reference ${ref}</p>
  ${body}
  ${signed}
</main></body></html>`;
}
