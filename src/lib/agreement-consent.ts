export type AgreementKind = "stage1" | "stage2" | "paid";

export function agreementTitle(kind: AgreementKind): string {
  if (kind === "stage1") return "MVP Creator Partnership Agreement";
  if (kind === "stage2") return "Stage 2 Creator Kit Addendum";
  return "Paid Ambassador Program Agreement — 3–6 Months";
}

export function agreementConsent(kind: AgreementKind): string {
  const documentName = kind === "stage1" ? `${agreementTitle(kind)} and Terms & Conditions` : agreementTitle(kind);
  return `I have read and agree to the ${documentName}, and I understand this is a legally binding agreement and that my typed name is my electronic signature.`;
}

export function agreementSignLabel(kind: AgreementKind): string {
  if (kind === "stage1") return "Accept and sign";
  return `Accept and sign the ${agreementTitle(kind)}`;
}
