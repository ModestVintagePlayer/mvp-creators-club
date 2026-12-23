import { currentAdmin, getAdminAccessKey } from "@/lib/auth";
import { emailTransportReady } from "@/lib/email";
import { json } from "@/lib/http";
import { shopifyConfigured } from "@/lib/shopify";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await currentAdmin();
  const access = await getAdminAccessKey();
  return json({
    admin,
    missingKey: access.missing,
    localPreviewKey: null,
    emailReady: emailTransportReady(),
    shopifyReady: shopifyConfigured(),
  });
}
