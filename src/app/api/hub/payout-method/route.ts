import { currentCreator } from "@/lib/auth";
import { stage1AgreementSigned } from "@/lib/onboarding";
import { assertSameOrigin, bad, cleanText, json } from "@/lib/http";
import { savePayoutMethod } from "@/lib/payouts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);
  if (!(await stage1AgreementSigned(creator.id))) return bad("Please accept your Partnership Agreement first.");
  const body = (await request.json().catch(() => null)) as { method?: string; email?: string } | null;
  try {
    await savePayoutMethod(creator.id, cleanText(body?.method, 20), cleanText(body?.email, 180));
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Could not save payout method.");
  }
  return json({ ok: true });
}
