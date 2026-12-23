import { currentAdmin } from "@/lib/auth";
import { bad } from "@/lib/http";
import { payoutCsv, payoutLedger } from "@/lib/payouts";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await currentAdmin())) return bad("Admin sign-in required.", 401);
  const csv = payoutCsv(await payoutLedger());
  const stamp = new Date().toISOString().slice(0, 7);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="mvp-payouts-${stamp}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
