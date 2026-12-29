import { escapeHtml } from "./http";
import { socialLinksHtml, socialLinksText } from "./socials";

export const HALL_OF_FAME_URL = "https://www.modestvintageplayer.com/collections/mvp-hall-of-fame";

const CREAM = "#FAF8F2";
const GREEN = "#013308";
const INK = "#1E2A20";
const MUTED = "#5E675E";
const GOLD = "#B0905C";
const LINE = "rgba(1,51,8,.14)";
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const SANS = "Jost,'Helvetica Neue',Arial,sans-serif";

const STAGE1_TERMS =
  "Stage 1: the Creator Kit may include any mix of eligible items totalling US$250 RRP or under. Within 45 days of delivery, upload at least 5 unique stills of the product in use, plus at least one video of at least 30 seconds featuring the kit, such as an unboxing, first use or any of the content ideas in the Creator Hub. You're welcome to share as much more as you like.";
const STAGE2_TERMS =
  "Stage 2: Invite-only for creators who meet Stage 1 content requirements to a high standard. Unlocks premium MVP items, including Golf Bags and Punching Bags. Within 45 days of delivery, upload at least 5 unique images, publish 1 tagged social post, and upload at least one video (30s+). You're welcome to share more.";
const PAID_PARTNERSHIP_LINE =
  "Our top creators may be invited into a paid partnership with MVP through the Paid Ambassador Program, with 3–6 month paid contracts for content creation.";
const FILE_TERMS = "Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays.";
const COMMERCIAL_TERMS =
  "Followers receive 10% off with your personal code. You earn 15% commission on every qualifying order placed with that code. Commissions are held for 30 days, then paid monthly from your Creator Hub.";
const BONUS_TERMS =
  "A one-off US$200 Paid Ad Bonus is earned only when a piece of your content scales past US$1,000 in MVP paid ad spend. It does not apply to organic use or initial ad testing.";

function originFrom(value?: string | null): string {
  const raw = value?.trim() || process.env.PUBLIC_BASE_URL?.trim() || process.env.APP_PUBLIC_URL?.trim() || "";
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

function fontFaces(origin: string): string {
  if (!origin) return "";
  const serif = escapeHtml(`${origin}/assets/fonts/CormorantGaramond.ttf`);
  const sans = escapeHtml(`${origin}/assets/fonts/Jost.ttf`);
  return `<style>
    @font-face{font-family:"Cormorant Garamond";src:url("${serif}") format("truetype");font-weight:500;font-style:normal;}
    @font-face{font-family:"Jost";src:url("${sans}") format("truetype");font-weight:300 400;font-style:normal;}
  </style>`;
}

function wordmark(origin?: string | null): string {
  const base = originFrom(origin);
  if (!base) {
    return `<p style="margin:0;font-family:${SERIF};font-size:28px;line-height:1;color:${GREEN};">Modest Vintage Player</p>`;
  }
  const src = escapeHtml(`${base}/assets/mvp-wordmark-green.png`);
  return `<img src="${src}" alt="Modest Vintage Player" width="220" style="display:block;width:220px;max-width:100%;height:auto;border:0;">`;
}

function cta(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 28px;">
    <tr>
      <td style="background:${GREEN};">
        <a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 22px;font-family:${SANS};font-size:12px;letter-spacing:.16em;text-transform:uppercase;text-decoration:none;color:${CREAM};">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;
}

function termLines(kind: "stage1" | "stage2" | "paid" | "club"): string[] {
  return kind === "stage2" || kind === "paid"
    ? [STAGE1_TERMS, STAGE2_TERMS, FILE_TERMS, COMMERCIAL_TERMS, BONUS_TERMS]
    : [STAGE1_TERMS, FILE_TERMS, COMMERCIAL_TERMS, BONUS_TERMS];
}

function termsBlock(kind: "stage1" | "stage2" | "paid" | "club"): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;border-top:1px solid ${LINE};">
    <tr><td style="padding-top:18px;">
      <p style="margin:0 0 10px;font-family:${SANS};font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:${GOLD};">MVP Creators Club terms</p>
      ${termLines(kind)
        .map(
          (line) =>
            `<p style="margin:0 0 8px;font-family:${SANS};font-size:13px;line-height:1.55;color:${MUTED};">${escapeHtml(line)}</p>`,
        )
        .join("")}
    </td></tr>
  </table>`;
}

function termsText(kind: "stage1" | "stage2" | "paid" | "club"): string {
  return termLines(kind).join("\n");
}

function wrap(title: string, body: string, origin?: string | null): string {
  const base = originFrom(origin);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  ${fontFaces(base)}
</head>
<body style="margin:0;padding:0;background:${CREAM};color:${INK};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM};">
    <tr>
      <td align="center" style="padding:36px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${CREAM};">
          <tr>
            <td style="padding:8px 8px 20px;border-bottom:1px solid ${LINE};">
              ${wordmark(origin)}
              <p style="margin:14px 0 0;font-family:${SANS};font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${GOLD};">MVP Creators Club</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 8px 8px;">
              <h1 style="margin:0 0 18px;font-family:${SERIF};font-weight:500;font-size:36px;line-height:1.12;color:${GREEN};">${title}</h1>
              <div style="font-family:${SANS};font-size:16px;line-height:1.65;color:${INK};">
                ${body}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 8px 8px;border-top:1px solid ${LINE};">
              <p style="margin:0 0 8px;font-family:${SANS};font-size:13px;line-height:1.5;color:${MUTED};">Modest Vintage Player · handcrafted, small-batch produced kit in premium genuine leather.</p>
              <p style="margin:0;font-family:${SANS};font-size:13px;line-height:1.5;"><a href="${HALL_OF_FAME_URL}" style="color:${GREEN};">MVP Hall of Fame</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function gearLine(product: string, sports?: string | null): string {
  const piece = product.trim() || "your selected MVP piece";
  const sport = sports?.trim();
  if (!sport) return piece;
  const lower = piece.toLowerCase();
  const named = ["golf", "boxing", "mma", "racquet", "padel", "pickleball", "tennis", "football", "basketball", "soccer"].some((word) =>
    lower.includes(word),
  );
  return named ? piece : `${sport} · ${piece}`;
}

function pieceSentence(product?: string | null, sports?: string | null): string {
  const piece = product?.trim();
  if (!piece) return "";
  return gearLine(piece, sports);
}

export function applicationReceivedEmail(
  name: string,
  origin?: string | null,
  sports?: string | null,
  product?: string | null,
) {
  const safe = escapeHtml(name);
  const piece = pieceSentence(product, sports);
  const pieceHtml = piece
    ? `<p style="margin:0 0 14px;">Your Stage 1 request is ${escapeHtml(piece)}.</p>`
    : "";
  const pieceText = piece ? `\n\nYour Stage 1 request is ${piece}.` : "";
  return {
    subject: "Application received · MVP Creators Club",
    html: wrap(
      "Application received",
      `<p style="margin:0 0 14px;">Dear ${safe},</p>
       <p style="margin:0 0 14px;">Thank you for applying to the MVP Creators Club. We read every application ourselves and will reply by email.</p>
       ${pieceHtml}
       <p style="margin:0 0 14px;">Nothing ships until your place is confirmed and your Partnership Agreement is signed.</p>
       ${cta(HALL_OF_FAME_URL, "Visit the MVP Hall of Fame")}
       ${termsBlock("club")}`,
      origin,
    ),
    text: `Dear ${name},\n\nThank you for applying to the MVP Creators Club. We read every application ourselves and will reply by email.${pieceText}\n\nNothing ships until your place is confirmed and your Partnership Agreement is signed.\n\n${termsText("club")}\n\n${HALL_OF_FAME_URL}`,
  };
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim() || "there";
}

function sportPhrase(sports?: string | null): string {
  const raw = (sports || "")
    .split(/\s*(?:·|,|\/)\s*/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  const phrases = raw.flatMap((part) => {
    if (part === "golf") return ["golf"];
    if (part === "boxing" || part === "boxing & mma" || part === "boxing and mma") return ["boxing and MMA"];
    if (part === "racquet" || part === "racquet sports") return ["racquet sports"];
    return [];
  });
  if (phrases.length === 0) return "";
  if (phrases.length === 1) return phrases[0];
  if (phrases.length === 2) return `${phrases[0]} and ${phrases[1]}`;
  return `${phrases.slice(0, -1).join(", ")}, and ${phrases[phrases.length - 1]}`;
}

export function applicationApprovedEmail(
  name: string,
  hubUrl: string,
  sports?: string | null,
  _product?: string | null,
  _discountCode?: string | null,
  _referralUrl?: string | null,
) {
  const given = firstName(name);
  const sport = sportPhrase(sports);
  const chosen = sport
    ? `We chose you for your content and the way you represent ${sport}.`
    : "We chose you for your content and the way you create.";
  const hubLink = `${hubOrigin(hubUrl)}/hub`;
  return {
    subject: `Welcome to the team, ${given} · MVP Creator Partner`,
    html: wrap(
      `Welcome to the team, ${escapeHtml(given)}.`,
      `<p style="margin:0 0 14px;">We're pleased to accept you as an MVP Creator Partner. ${escapeHtml(chosen)}</p>
       <p style="margin:0 0 8px;">1. Review and sign your Partnership Agreement.</p>
       <p style="margin:0 0 8px;">2. Choose your Creator Kit.</p>
       ${cta(hubUrl, "Review your agreement")}
       <p style="margin:0 0 14px;">${escapeHtml(PAID_PARTNERSHIP_LINE)}</p>
       <p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:${MUTED};">This private link works for 2 days. After that, you can request a new one from the <a href="${escapeHtml(hubLink)}" style="color:${GREEN};">Creator Hub</a>.</p>`,
      hubUrl,
    ),
    text: `Welcome to the team, ${given}.\n\nWe're pleased to accept you as an MVP Creator Partner. ${chosen}\n\n1. Review and sign your Partnership Agreement.\n2. Choose your Creator Kit.\n\n${hubUrl}\n\n${PAID_PARTNERSHIP_LINE}\n\nThis private link works for 2 days. After that, you can request a new one from the Creator Hub.`,
  };
}

function hubOrigin(hubUrl: string): string {
  try {
    return new URL(hubUrl).origin;
  } catch {
    return "https://creators.modestvintageplayer.com";
  }
}

function agreementEmailInner(html: string): string {
  const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/i)?.[1] || html;
  return main
    .replace(/<p class="eyebrow">[\s\S]*?<\/p>/i, "")
    .replace(/<!DOCTYPE[\s\S]*?<body[^>]*>/i, "")
    .replace(/<\/body>[\s\S]*$/i, "")
    .trim();
}

function agreementEmailText(html: string): string {
  return agreementEmailInner(html)
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(p|h1|h2|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function agreementSignedEmail(
  name: string,
  hubUrl: string,
  agreementHtml: string,
  title: string,
  kind: "stage1" | "stage2" | "paid" = "stage1",
) {
  const safe = escapeHtml(name);
  const inner = agreementEmailInner(agreementHtml);
  const next = kind === "stage1" ? " Open your Creator Hub to choose your Creator Kit." : " Open your Creator Hub to continue.";
  return {
    subject: `${title} signed · MVP Creators Club`,
    html: wrap(
      `${escapeHtml(title)} signed`,
      `<p style="margin:0 0 14px;">Dear ${safe},</p>
       <p style="margin:0 0 14px;">Your ${escapeHtml(title)} is signed.${next}</p>
       ${cta(hubUrl, "Open your Creator Hub")}
       <div style="margin-top:24px;padding-top:16px;border-top:1px solid ${LINE};">
         <style>h1,h2{font-family:${SERIF};font-weight:500;color:${GREEN};font-size:20px;line-height:1.25;margin:18px 0 8px}p{font-size:15px;line-height:1.55;margin:0 0 10px}</style>
         ${inner}
       </div>`,
      hubUrl,
    ),
    text: `Dear ${name},\n\nYour ${title} is signed.${next}\n${hubUrl}\n\n${agreementEmailText(agreementHtml)}`,
  };
}

export function applicationDeclinedEmail(name: string, origin?: string | null) {
  const safe = escapeHtml(name);
  return {
    subject: "Your MVP Creators Club application",
    html: wrap(
      "Thank you for applying",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(firstName(name))},</p>
       <p style="margin:0 0 14px;">Thank you for introducing yourself to the MVP Creators Club. We are unable to offer a place at this time.</p>
       <p style="margin:0 0 14px;">We appreciate the care you took, and we wish you well in your sport.</p>
       ${cta(HALL_OF_FAME_URL, "Visit the MVP Hall of Fame")}`,
      origin,
    ),
    text: `Hi ${firstName(name)},\n\nThank you for introducing yourself to the MVP Creators Club. We are unable to offer a place at this time.\n\nWe appreciate the care you took, and we wish you well in your sport.\n\n${HALL_OF_FAME_URL}`,
  };
}

function hubPlain(origin?: string | null): string {
  const base = originFrom(origin);
  return base ? `${base}/hub` : HALL_OF_FAME_URL;
}

function countPhrase(photos: number, videos: number): string {
  const parts = [
    photos > 0 ? `${photos} photo${photos === 1 ? "" : "s"}` : "",
    videos > 0 ? `${videos} video${videos === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  if (parts.length === 0) return "your content";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} and ${parts[1]}`;
}

function sportContent(sports?: string | null): string {
  const sport = sportPhrase(sports);
  return sport ? `your ${sport} content` : "";
}

function magicLinkNote(hubUrl: string): { html: string; text: string; hub: string } {
  const hub = `${hubOrigin(hubUrl)}/hub`;
  return {
    hub,
    html: `<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:${MUTED};">This private link works for 2 days. After that, you can request a new one from the <a href="${escapeHtml(hub)}" style="color:${GREEN};">Creator Hub</a>.</p>`,
    text: `This private link works for 2 days. After that, you can request a new one from the Creator Hub.`,
  };
}

export function kitDispatchedEmail(
  name: string,
  product: string,
  tracking: string,
  sports?: string | null,
  origin?: string | null,
  stage: "s1" | "s2" = "s1",
  trackingUrl?: string | null,
  trackingItems?: { label: string; url?: string | null }[],
) {
  const given = firstName(name);
  const piece = product.trim() || "your selected MVP piece";
  const hub = hubPlain(origin);
  const stageLabel = stage === "s2" ? "Stage 2" : "Stage 1";
  const windowCopy =
    stage === "s2"
      ? "The 45-day content window begins when the kit is delivered. Stage 2 asks for at least 5 photos, 1 tagged social post, and at least one video of at least 30 seconds."
      : "The 45-day content window begins when the kit is delivered. Upload from your Creator Hub.";
  const items = trackingItems?.length ? trackingItems : [{ label: tracking, url: trackingUrl || null }];
  const trackingHtml = items
    .map((item) => `<p style="margin:0 0 14px;">${escapeHtml(item.label)}${item.url ? ` <a href="${escapeHtml(item.url)}" style="color:${GREEN};">Track package</a>` : ""}</p>`)
    .join("");
  const trackingText = items.map((item) => `${item.label}${item.url ? `\n${item.url}` : ""}`).join("\n");
  return {
    subject: "Your Creator Kit is on its way",
    html: wrap(
      "Your Creator Kit is on its way",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">Your ${stageLabel} Creator Kit, ${escapeHtml(piece)}, has been dispatched.</p>
       ${trackingHtml}
       <p style="margin:0 0 14px;">${escapeHtml(windowCopy)} ${escapeHtml(FILE_TERMS)}</p>
       ${cta(hub, "Open your Creator Hub")}
       ${termsBlock(stage === "s2" ? "stage2" : "stage1")}`,
      origin,
    ),
    text: `Hi ${given},\n\nYour ${stageLabel} Creator Kit, ${piece}, has been dispatched.\n${trackingText}\n\n${windowCopy} ${FILE_TERMS}\n${hub}\n\n${termsText(stage === "s2" ? "stage2" : "stage1")}\n\n${HALL_OF_FAME_URL}`,
  };
}

export function stage2InviteEmail(name: string, hubUrl: string, sports?: string | null) {
  const given = firstName(name);
  const sport = sportContent(sports);
  const chosen = sport
    ? `We loved ${sport}, and we would like to invite you to Stage 2.`
    : "We would like to invite you to Stage 2.";
  const link = magicLinkNote(hubUrl);
  return {
    subject: `You're invited to Stage 2, ${given}`,
    html: wrap(
      `You're invited to Stage 2, ${escapeHtml(given)}.`,
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">${escapeHtml(chosen)}</p>
       <p style="margin:0 0 14px;">Stage 2 is invite-only and opens up our premium pieces, including golf bags and heavy punching bags, depending on availability in your region.</p>
       <p style="margin:0 0 14px;">Sign the Stage 2 addendum and choose what you'd like in your Creator Hub.</p>
       <p style="margin:0 0 14px;">${escapeHtml(PAID_PARTNERSHIP_LINE)}</p>
       ${cta(hubUrl, "Open your Creator Hub")}
       ${link.html}
       ${termsBlock("stage2")}`,
      hubUrl,
    ),
    text: `You're invited to Stage 2, ${given}.\n\nHi ${given},\n\n${chosen}\n\nStage 2 is invite-only and opens up our premium pieces, including golf bags and heavy punching bags, depending on availability in your region.\n\nSign the Stage 2 addendum and choose what you'd like in your Creator Hub.\n\n${PAID_PARTNERSHIP_LINE}\n\n${hubUrl}\n\n${link.text}\n\n${termsText("stage2")}\n\n${HALL_OF_FAME_URL}`,
  };
}

export function stage3InviteEmail(name: string, hubUrl: string, months: number, terms: string) {
  const given = firstName(name);
  const link = magicLinkNote(hubUrl);
  return {
    subject: `Paid Ambassador invitation · ${months} months`,
    html: wrap(
      `You're invited, ${escapeHtml(given)}.`,
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">We would like to invite you into the Paid Ambassador Program for ${months} months.</p>
       <p style="margin:0 0 14px;">${escapeHtml(terms)}</p>
       <p style="margin:0 0 14px;">Review and sign the paid agreement in your Creator Hub.</p>
       ${cta(hubUrl, "Open your Creator Hub")}
       ${link.html}
       ${termsBlock("paid")}`,
      hubUrl,
    ),
    text: `You're invited, ${given}.\n\nHi ${given},\n\nWe would like to invite you into the Paid Ambassador Program for ${months} months.\n${terms}\n\nReview and sign the paid agreement in your Creator Hub.\n${hubUrl}\n\n${link.text}\n\n${termsText("paid")}\n\n${HALL_OF_FAME_URL}`,
  };
}

export function contentReceivedEmail(input: {
  name: string;
  sports?: string | null;
  photos: number;
  videos: number;
  photoTotal: number;
  videoTotal: number;
  stage?: string | null;
  origin?: string | null;
}) {
  const given = firstName(input.name);
  const sport = sportContent(input.sports);
  const received = countPhrase(input.photos, input.videos);
  const progress =
    input.stage === "paid"
      ? ""
      : input.photoTotal >= 5 && input.videoTotal >= 1
        ? "You've met the minimum."
        : `You now have ${input.photoTotal} of 5 photos and ${input.videoTotal} of 1 video toward the minimum.`;
  const sportLine = sport ? ` We look forward to seeing more of ${sport}.` : "";
  const hub = hubPlain(input.origin);
  const progressHtml = progress ? ` ${escapeHtml(progress)}` : "";
  const progressText = progress ? ` ${progress}` : "";
  return {
    subject: `We received your content, ${given}`,
    html: wrap(
      "Thank you for sending your content",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">We received ${escapeHtml(received)}.${progressHtml}</p>
       <p style="margin:0 0 14px;">You're welcome to share as much more as you like.${escapeHtml(sportLine)}</p>
       ${cta(hub, "Open your Creator Hub")}`,
      hub,
    ),
    text: `Hi ${given},\n\nWe received ${received}.${progressText}\n\nYou're welcome to share as much more as you like.${sportLine}\n${hub}`,
  };
}

export function contentApprovedEmail(input: {
  name: string;
  sports?: string | null;
  photos: number;
  videos: number;
  origin?: string | null;
}) {
  const given = firstName(input.name);
  const sport = sportContent(input.sports);
  const count = countPhrase(input.photos, input.videos);
  const sportLine = sport ? ` Keep sharing ${sport}.` : " Keep creating.";
  const hub = hubPlain(input.origin);
  return {
    subject: `Your content is approved, ${given}`,
    html: wrap(
      "Your content is approved",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">We approved ${escapeHtml(count)}.${escapeHtml(sportLine)}</p>
       ${cta(hub, "Open your Creator Hub")}`,
      hub,
    ),
    text: `Hi ${given},\n\nWe approved ${count}.${sportLine}\n${hub}`,
  };
}

export function contentChangesEmail(input: {
  name: string;
  photos: number;
  videos: number;
  notes: string[];
  origin?: string | null;
}) {
  const given = firstName(input.name);
  const count = countPhrase(input.photos, input.videos);
  const notes = input.notes.map((note) => note.trim()).filter(Boolean);
  const noteHtml = notes.map((note) => `<p style="margin:0 0 14px;">${escapeHtml(note)}</p>`).join("");
  const noteText = notes.length ? `${notes.join("\n")}\n` : "";
  const hub = hubPlain(input.origin);
  return {
    subject: `A note on your content, ${given}`,
    html: wrap(
      "A note on your content",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">We'd love a small update to ${escapeHtml(count)}.</p>
       ${noteHtml}
       <p style="margin:0 0 14px;">You can upload the new version in your Creator Hub.</p>
       ${cta(hub, "Open your Creator Hub")}`,
      hub,
    ),
    text: `Hi ${given},\n\nWe'd love a small update to ${count}.\n${noteText}You can upload the new version in your Creator Hub.\n${hub}`,
  };
}

export function kitDeliveredEmail(input: {
  name: string;
  sports?: string | null;
  stage: "s1" | "s2";
  origin?: string | null;
}) {
  const given = firstName(input.name);
  const sport = sportContent(input.sports);
  const stageLabel = input.stage === "s2" ? "Stage 2" : "Stage 1";
  const windowCopy =
    input.stage === "s2"
      ? "Within 45 days of delivery, upload at least 5 photos, publish 1 tagged social post, and upload at least one video of at least 30 seconds."
      : "Within 45 days of delivery, upload at least 5 photos and 1 video of at least 30 seconds.";
  const sportLine = sport ? ` We can't wait to see ${sport}.` : "";
  const hub = hubPlain(input.origin);
  return {
    subject: `Your Creator Kit has arrived, ${given}`,
    html: wrap(
      "Your Creator Kit has arrived",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">Your ${stageLabel} Creator Kit has arrived. Now is the time to start creating.${escapeHtml(sportLine)}</p>
       <p style="margin:0 0 14px;">${escapeHtml(windowCopy)} You're welcome to share more. ${escapeHtml(FILE_TERMS)}</p>
       ${cta(hub, "Open your Creator Hub")}`,
      hub,
    ),
    text: `Hi ${given},\n\nYour ${stageLabel} Creator Kit has arrived. Now is the time to start creating.${sportLine}\n\n${windowCopy} You're welcome to share more. ${FILE_TERMS}\n${hub}`,
  };
}

export function cashBonusEmail(input: {
  name: string;
  hasPayoutMethod: boolean;
  origin?: string | null;
}) {
  const given = firstName(input.name);
  const payoutLine = input.hasPayoutMethod
    ? "The MVP team will arrange payment."
    : "The MVP team will arrange payment. Please add your PayPal or Wise details in your Creator Hub.";
  const hub = hubPlain(input.origin);
  return {
    subject: `You've earned a US$200 cash bonus, ${given}`,
    html: wrap(
      "You've earned a US$200 cash bonus",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">Congratulations. Your content is now running in one of our scaled ad campaigns, which earns you a one-off US$200 cash bonus.</p>
       <p style="margin:0 0 14px;">${escapeHtml(payoutLine)}</p>
       ${cta(hub, "Open your Creator Hub")}`,
      hub,
    ),
    text: `Hi ${given},\n\nCongratulations. Your content is now running in one of our scaled ad campaigns, which earns you a one-off US$200 cash bonus.\n\n${payoutLine}\n${hub}`,
  };
}

export function payoutSentEmail(input: {
  name: string;
  amountCents: number;
  method: string | null;
  paidAt: string;
  origin?: string | null;
}) {
  const given = firstName(input.name);
  const amount = `US$${(input.amountCents / 100).toFixed(2)}`;
  const method = input.method === "wise" ? "Wise" : input.method === "paypal" ? "PayPal" : "your saved payout method";
  const date = new Date(input.paidAt).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
  const hub = hubPlain(input.origin);
  return {
    subject: `Your payout has been sent, ${given}`,
    html: wrap(
      "Your payout has been sent",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(given)},</p>
       <p style="margin:0 0 14px;">We sent ${escapeHtml(amount)} by ${escapeHtml(method)} on ${escapeHtml(date)}.</p>
       ${cta(hub, "Open your Creator Hub")}`,
      hub,
    ),
    text: `Hi ${given},\n\nWe sent ${amount} by ${method} on ${date}.\n${hub}`,
  };
}

export function adminMagicLinkEmail(adminUrl: string) {
  return {
    subject: "Your MVP Admin sign-in link",
    html: wrap(
      "Your private Admin sign-in link",
      `<p style="margin:0 0 14px;">Use this private link to open MVP Admin. It stays usable for 2 days and can be opened more than once during that time.</p>
       <p style="margin:0 0 14px;">If you did not ask for this link, you can ignore this email.</p>
       ${cta(adminUrl, "Sign in to MVP Admin")}`,
      adminUrl,
    ),
    text: `Use this private link to open MVP Admin. It stays usable for 2 days and can be opened more than once during that time.\n${adminUrl}\n\nIf you did not ask for this link, you can ignore this email.`,
  };
}

export function magicLinkEmail(name: string, hubUrl: string) {
  return {
    subject: "Your Creator Hub sign-in link",
    html: wrap(
      "Your private sign-in link",
      `<p style="margin:0 0 14px;">Dear ${escapeHtml(name)},</p>
       <p style="margin:0 0 14px;">Use this private link to open your Creator Hub. It stays usable for 2 days and can be opened more than once during that time.</p>
       ${cta(hubUrl, "Sign in to the Creator Hub")}`,
      hubUrl,
    ),
    text: `Dear ${name},\n\nUse this private link to open your Creator Hub. It stays usable for 2 days and can be opened more than once during that time.\n${hubUrl}`,
  };
}

export function adminPingEmail(input: {
  name: string;
  email: string;
  country: string;
  sports: string;
  product: string;
  reviewUrl: string;
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}) {
  const socials = { instagram: input.instagram, tiktok: input.tiktok, youtube: input.youtube };
  return {
    subject: `New creator application · ${input.name}`,
    html: wrap(
      "New application to review",
      `<p style="margin:0 0 14px;">${escapeHtml(input.name)} (${escapeHtml(input.email)}) applied from ${escapeHtml(input.country)}.</p>
       <p style="margin:0 0 14px;">Sport(s): ${escapeHtml(input.sports)}</p>
       <p style="margin:0 0 14px;">Social: ${socialLinksHtml(socials)}</p>
       <p style="margin:0 0 14px;">Stage 1 piece: ${escapeHtml(gearLine(input.product, input.sports))}</p>
       ${cta(input.reviewUrl, "Open Admin to approve or decline")}`,
      input.reviewUrl,
    ),
    text: `${input.name} (${input.email}) applied from ${input.country}.\nSport(s): ${input.sports}\n${socialLinksText(socials)}\nStage 1 piece: ${gearLine(input.product, input.sports)}\n${input.reviewUrl}`,
  };
}

export function giftOrderPendingEmail(input: {
  name: string;
  email: string;
  stage: string;
  product: string;
  reviewUrl: string;
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}) {
  return giftOrderPlacedEmail({ ...input, orderRef: "pending" });
}

export function giftOrderFailedEmail(input: {
  name: string;
  email: string;
  stage: string;
  product: string;
  error: string;
  reviewUrl: string;
}) {
  return {
    subject: `VIP gift order failed · ${input.name}`,
    html: wrap(
      "VIP gift order failed",
      `<p style="margin:0 0 14px;">${escapeHtml(input.name)} (${escapeHtml(input.email)}) could not complete a ${escapeHtml(input.stage)} gift order.</p>
       <p style="margin:0 0 14px;">Piece: ${escapeHtml(input.product)}</p>
       <p style="margin:0 0 14px;">Error: ${escapeHtml(input.error)}</p>
       <p style="margin:0 0 14px;">The creator was not shown a confirmed order. If a Shopify draft exists, a retry reuses that same draft.</p>
       ${cta(input.reviewUrl, "Open Admin")}`,
      input.reviewUrl,
    ),
    text: `${input.name} (${input.email}) could not complete a ${input.stage} gift order.\nPiece: ${input.product}\nError: ${input.error}\n${input.reviewUrl}`,
  };
}

export function giftOrderPlacedEmail(input: {
  name: string;
  email: string;
  stage: string;
  product: string;
  orderRef: string;
  reviewUrl: string;
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}) {
  const socials = { instagram: input.instagram, tiktok: input.tiktok, youtube: input.youtube };
  return {
    subject: `VIP gift order placed · ${input.name}`,
    html: wrap(
      "VIP gift order placed",
      `<p style="margin:0 0 14px;">${escapeHtml(input.name)} (${escapeHtml(input.email)}) placed a ${escapeHtml(input.stage)} gift order.</p>
       <p style="margin:0 0 14px;">Social: ${socialLinksHtml(socials)}</p>
       <p style="margin:0 0 14px;">Piece: ${escapeHtml(input.product)}</p>
       <p style="margin:0 0 14px;">Shopify order: ${escapeHtml(input.orderRef)}. This is a $0 VIP Creators Club order ready for fulfilment.</p>
       ${cta(input.reviewUrl, "Open Admin")}`,
      input.reviewUrl,
    ),
    text: `${input.name} (${input.email}) placed a ${input.stage} gift order.\n${socialLinksText(socials)}\nPiece: ${input.product}\nShopify order: ${input.orderRef}. This is a $0 VIP Creators Club order ready for fulfilment.\n${input.reviewUrl}`,
  };
}

export function contentUploadedEmail(input: {
  name: string;
  email: string;
  stage: string;
  filename: string;
  mimeType: string;
  kind: string;
  uploadCount: number;
  uploadLimit: number;
  reviewUrl: string;
  instagram?: string | null;
  tiktok?: string | null;
  youtube?: string | null;
}) {
  const socials = { instagram: input.instagram, tiktok: input.tiktok, youtube: input.youtube };
  return {
    subject: `New content uploaded · ${input.name}`,
    html: wrap(
      "New creator content to review",
      `<p style="margin:0 0 14px;">${escapeHtml(input.name)} (${escapeHtml(input.email)}) has submitted new content for ${escapeHtml(input.stage)}.</p>
       <p style="margin:0 0 14px;">Social: ${socialLinksHtml(socials)}</p>
       <p style="margin:0 0 14px;">Open the content library to review everything they've sent.</p>
       ${cta(input.reviewUrl, "Open the Content Library")}`,
      input.reviewUrl,
    ),
    text: `${input.name} (${input.email}) has submitted new content for ${input.stage}.\n${socialLinksText(socials)}\nOpen the content library to review everything they've sent.\n${input.reviewUrl}`,
  };
}
