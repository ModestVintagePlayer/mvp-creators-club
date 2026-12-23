import { currentAdmin, currentCreator } from "@/lib/auth";
import { agreementHtml } from "@/lib/agreements";
import { sportLabelList } from "@/lib/catalog";
import { giftLabel } from "@/lib/variants";
import { sqlOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const row = await sqlOne<{
    creator_id: string;
    body_html: string;
    reference: string;
    status: string;
    kind: "stage1" | "stage2" | "paid";
    duration_months: number | null;
    retainer_terms: string | null;
    signed_name: string | null;
    signed_at: string | null;
    signed_ip: string | null;
    full_name: string;
    email: string;
    sports: string[];
    stage1_product_title: string | null;
    stage1_variant_title: string | null;
    stage2_product_title: string | null;
  }>(
    `select c.creator_id, c.body_html, c.reference, c.status, c.kind, c.duration_months, c.retainer_terms,
            c.signed_name, c.signed_at, c.signed_ip, p.full_name, p.email, p.sports,
            p.stage1_product_title, p.stage1_variant_title, p.stage2_product_title
     from contracts c
     join creators p on p.id = c.creator_id
     where c.id = $1`,
    [id],
  );
  if (!row) return new Response("Not found", { status: 404 });
  const admin = await currentAdmin();
  const creator = await currentCreator();
  if (!admin && creator?.id !== row.creator_id) return new Response("Not found", { status: 404 });

  const html =
    row.status === "signed"
      ? row.body_html
      : agreementHtml({
          kind: row.kind,
          reference: row.reference,
          creatorName: row.full_name,
          email: row.email,
          sports: sportLabelList(row.sports || []),
          productTitle: row.kind === "stage2" ? row.stage2_product_title : giftLabel(row.stage1_product_title, row.stage1_variant_title),
          durationMonths: row.duration_months,
          retainerTerms: row.retainer_terms,
        });

  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      ...(download ? { "content-disposition": `attachment; filename="${row.reference}.html"` } : {}),
    },
  });
}
