import { HubApp } from "@/components/HubApp";
import { currentAdmin } from "@/lib/auth";
import { parsePreviewStep } from "@/lib/creator-preview";
import "../hub.css";

export default async function HubPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.preview) ? params.preview[0] : params.preview;
  const previewStep = (await currentAdmin()) ? parsePreviewStep(raw) : null;
  return <HubApp previewStep={previewStep} />;
}
