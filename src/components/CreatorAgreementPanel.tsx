"use client";

import { FormEvent, useEffect, useState } from "react";
import { agreementConsent, agreementSignLabel, type AgreementKind } from "@/lib/agreement-consent";
import { hubFetch } from "@/lib/hub-guard";

function agreementBody(html: string): string {
  const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/i)?.[1] || html;
  return main
    .replace(/<p class="eyebrow">[\s\S]*?<\/p>/i, "")
    .replace(/<h1>[\s\S]*?<\/h1>/i, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .trim();
}

export function CreatorAgreementPanel({
  contractId,
  title,
  kind,
  defaultName,
  onSigned,
  agreementHtml,
}: {
  contractId: string;
  title: string;
  kind: string;
  defaultName: string;
  onSigned: () => Promise<void> | void;
  agreementHtml?: string;
}) {
  const agreementKind: AgreementKind = kind === "stage2" || kind === "paid" ? kind : "stage1";
  const consent = agreementConsent(agreementKind);
  const [accepted, setAccepted] = useState(false);
  const [signedName, setSignedName] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [body, setBody] = useState("");
  const [loadError, setLoadError] = useState("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (agreementHtml) {
      setBody(agreementBody(agreementHtml));
      setLoadError("");
      return;
    }
    let cancelled = false;
    fetch(`/api/agreements/${contractId}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("The agreement could not be loaded.");
        return response.text();
      })
      .then((html) => {
        if (!cancelled) setBody(agreementBody(html));
      })
      .catch(() => {
        if (!cancelled) setLoadError("The agreement could not be loaded. Please refresh and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [contractId, agreementHtml]);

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
    try {
      const response = await hubFetch("/api/hub/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contractId, signedName: signedName.trim(), accepted: true }),
      });
      const data = await response.json().catch(() => ({} as { error?: string }));
      if (!response.ok) {
        setError(data.error || "The agreement could not be signed.");
        return;
      }
      await onSigned();
    } catch {
      setError("The agreement could not be signed. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="agreement-panel" onSubmit={submit}>
      <h2>{title}</h2>
      {loadError ? <p className="agreement-error" role="alert">{loadError}</p> : null}
      <div className={`agreement-scroll${expanded ? " is-open" : ""}`} dangerouslySetInnerHTML={{ __html: body || "<p>Loading the agreement…</p>" }} />
      <button type="button" className="agreement-expand" onClick={() => setExpanded((open) => !open)}>
        {expanded ? "Show less" : "Read full agreement"}
      </button>
      <label className="agreement-consent">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
        <span>{consent}</span>
      </label>
      <label className="agreement-name">
        Full legal name
        <input value={signedName} onChange={(e) => setSignedName(e.target.value)} placeholder={defaultName} autoComplete="name" />
      </label>
      {error ? <p className="agreement-error" role="alert">{error}</p> : null}
      <button type="submit" className="btn" disabled={submitting || !accepted || !body}>{submitting ? "Signing…" : agreementSignLabel(agreementKind)}</button>
    </form>
  );
}
