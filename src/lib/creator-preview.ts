export const PREVIEW_STEPS = ["email", "agreement", "welcome", "kit", "hub"] as const;

export type PreviewStep = (typeof PREVIEW_STEPS)[number];

export function parsePreviewStep(value: string | null | undefined): PreviewStep | null {
  const step = value?.trim().toLowerCase() || "";
  return (PREVIEW_STEPS as readonly string[]).includes(step) ? (step as PreviewStep) : null;
}

export function previewStepHref(step: PreviewStep): string {
  return `/hub?preview=${step}`;
}

export const PREVIEW_CONTRACT_ID = "preview_contract";
export const PREVIEW_ORDER_ID = "preview_order";
