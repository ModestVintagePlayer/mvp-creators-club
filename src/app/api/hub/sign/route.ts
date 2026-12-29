import { currentAdmin, currentCreator } from "@/lib/auth";
import { agreementConsent, agreementTitle } from "@/lib/agreement-consent";
import { TEST_CREATOR_EMAIL, agreementHtml } from "@/lib/agreements";
import { sportLabelList } from "@/lib/catalog";
import { sql, sqlOne } from "@/lib/db";
import { assertSameOrigin, bad, cleanText, clientIp, json, publicOrigin } from "@/lib/http";
import { sendSignedAgreementEmail } from "@/lib/program";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);

  const preview = (await currentAdmin()) || request.headers.get("cookie")?.includes("mvp_hub_preview=");
  if (preview && creator.email.trim().toLowerCase() !== TEST_CREATOR_EMAIL) {
    return bad("Admin preview cannot sign an agreement for a creator.", 403);
  }

  const body = (await request.json().catch(() => null)) as {
    contractId?: string;
    signedName?: string;
    accepted?: boolean;
  } | null;
  const contractId = cleanText(body?.contractId, 80);
  const signedName = cleanText(body?.signedName, 120);
  if (body?.accepted !== true) return bad("Please confirm that you have read and agree to the agreement.");
  if (!contractId || signedName.length < 2) return bad("Please type your full legal name to sign.");

  const contract = await sqlOne<{
    id: string;
    creator_id: string;
    kind: "stage1" | "stage2" | "paid";
    reference: string;
    status: string;
    duration_months: number | null;
    retainer_terms: string | null;
  }>("select id, creator_id, kind, reference, status, duration_months, retainer_terms from contracts where id = $1", [contractId]);

  if (!contract || contract.creator_id !== creator.id) return bad("Agreement not found.", 404);
  if (contract.status === "signed") return bad("This agreement is already signed.");

  const signedAt = new Date().toISOString();
  const ip = clientIp(request);
  const ua = (request.headers.get("user-agent") || "").slice(0, 300);
  const html = agreementHtml({
    kind: contract.kind,
    reference: contract.reference,
    creatorName: creator.full_name,
    email: creator.email,
    sports: sportLabelList(creator.sports || []),
    productTitle: contract.kind === "stage2" ? creator.stage2_product_title : "Chosen in the Creator Hub after signing",
    durationMonths: contract.duration_months,
    retainerTerms: contract.retainer_terms,
    signedName,
    signedAt,
    signedIp: ip,
    consentText: agreementConsent(contract.kind, agreementTitle(contract.kind)),
  });

  const updated = await sqlOne<{ id: string }>(
    `update contracts set status = 'signed', signed_name = $2, signed_at = $3, signed_ip = $4, signed_user_agent = $5, body_html = $6
     where id = $1 and status <> 'signed'
     returning id`,
    [contract.id, signedName, signedAt, ip, ua, html],
  );
  if (!updated) return bad("This agreement is already signed.");

  await sendSignedAgreementEmail(creator, publicOrigin(request), html, agreementTitle(contract.kind), contract.kind).catch(() => undefined);
  return json({ ok: true });
}
