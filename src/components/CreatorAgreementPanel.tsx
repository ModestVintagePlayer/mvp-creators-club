"use client";

import { FormEvent, useState } from "react";
const AGREEMENT_CONSENT =
  "I have read and agree to the MVP Creator Partnership Agreement and Terms & Conditions, and I understand this is a legally binding agreement and that my typed name is my electronic signature.";

export function CreatorAgreementPanel({
  contractId,
  title,
  defaultName,
  onSigned,
}: {
  contractId: string;
  title: string;
  defaultName: string;
  onSigned: () => Promise<void> | void;
}) {
  const [accepted, setAccepted] = useState(false);
  const [signedName, setSignedName] = useState(defaultName);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accepted) {
      setError("Please confirm that you have read and agree to the agreement.");
      return;
    }
    if (signedName.trim().length < 2) {
      setError("Please type your full legal name.");
      return;
    }
    setSubmitting(true);
    setError("");
    const response = await fetch("/api/hub/sign", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contractId, signedName: signedName.trim(), accepted: true }),
    });
    const data = await response.json().catch(() => ({} as { error?: string }));
    setSubmitting(false);
    if (!response.ok) {
      setError(data.error || "The agreement could not be signed.");
      return;
    }
    await onSigned();
  }

  return (
    <form className="agreement-panel" onSubmit={submit}>
      <h2>{title}</h2>
      <iframe className="agreement-frame" title={title} src={`/api/agreements/${contractId}`} />
      <label className="agreement-consent">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
        <span>{AGREEMENT_CONSENT}</span>
      </label>
      <label className="agreement-name">
        Full legal name
        <input value={signedName} onChange={(e) => setSignedName(e.target.value)} autoComplete="name" />
      </label>
      {error ? <p className="agreement-error" role="alert">{error}</p> : null}
      <button type="submit" className="btn" disabled={submitting || !accepted}>{submitting ? "Signing…" : "Accept the Partnership Agreement"}</button>
    </form>
  );
}
