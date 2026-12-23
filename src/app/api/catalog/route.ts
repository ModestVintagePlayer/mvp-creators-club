import { loadCatalog } from "@/lib/shopify";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const catalog = await loadCatalog();
  return json(catalog);
}
