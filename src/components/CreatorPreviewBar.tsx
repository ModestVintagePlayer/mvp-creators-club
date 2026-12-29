"use client";

import { useState } from "react";
import { PREVIEW_STEPS, previewStepHref, type PreviewStep } from "@/lib/creator-preview";

const STEP_LABEL: Record<PreviewStep, string> = {
  email: "Email",
  agreement: "Agreement",
  welcome: "Welcome",
  kit: "Kit",
  hub: "Hub",
};

export function CreatorPreviewBar({
  step,
  onStep,
}: {
  step: PreviewStep;
  onStep: (step: PreviewStep) => void;
}) {
  const [open, setOpen] = useState(true);
  const [hidden, setHidden] = useState(false);

  if (hidden) {
    return (
      <div className="preview-bar is-hidden">
        <button type="button" className="preview-bar-toggle" onClick={() => setHidden(false)}>
          Show preview
        </button>
        <a href="/admin">Back to admin</a>
      </div>
    );
  }

  return (
    <div className={`preview-bar${open ? "" : " is-collapsed"}`}>
      <div className="preview-bar-row">
        <button type="button" className="preview-bar-toggle" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          {open ? "Preview" : "Preview steps"}
        </button>
        {open ? (
          <nav className="preview-steps" aria-label="Creator preview steps">
            {PREVIEW_STEPS.map((item) => (
              <a
                key={item}
                href={previewStepHref(item)}
                className={item === step ? "is-current" : ""}
                aria-current={item === step ? "step" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onStep(item);
                }}
              >
                {STEP_LABEL[item]}
              </a>
            ))}
          </nav>
        ) : null}
        <a className="preview-back" href="/admin">Back to admin</a>
        <button type="button" className="preview-bar-dismiss" onClick={() => setHidden(true)} aria-label="Dismiss preview bar">
          ×
        </button>
      </div>
    </div>
  );
}
