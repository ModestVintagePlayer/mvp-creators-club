import { currentCreator } from "@/lib/auth";
import { agreementHtml } from "@/lib/agreements";
import { sportLabelList } from "@/lib/catalog";
import { giftLabel } from "@/lib/variants";
import { sql, sqlOne } from "@/lib/db";
import { assertSameOrigin, bad, cleanText, clientIp, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);

  const body = (await request.json().catch(() => null)) as { contractId?: string; signedName?: string } | null;
  const contractId = cleanText(body?.contractId, 80);
  const signedName = cleanText(body?.signedName, 120);
  if (!contractId || signedName.length < 2) return bad("Please type your full name to sign.");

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
    productTitle: contract.kind === "stage2" ? creator.stage2_product_title : giftLabel(creator.stage1_product_title, creator.stage1_variant_title),
    durationMonths: contract.duration_months,
    retainerTerms: contract.retainer_terms,
    signedName,
    signedAt,
    signedIp: ip,
  });

  await sql(
    `update contracts set status = 'signed', signed_name = $2, signed_at = $3, signed_ip = $4, signed_user_agent = $5, body_html = $6
     where id = $1`,
    [contract.id, signedName, signedAt, ip, ua, html],
  );
  return json({ ok: true });
}
