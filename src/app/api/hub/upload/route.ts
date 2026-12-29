import { currentCreator } from "@/lib/auth";
import { assertSameOrigin, bad } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const creator = await currentCreator();
  if (!creator) return bad("Please sign in to the Creator Hub.", 401);
  return bad("Please use the resumable upload in the Creator Hub.");
}
