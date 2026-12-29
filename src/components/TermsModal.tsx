"use client";

import { useEffect, useRef } from "react";

export function TermsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="terms-overlay" onClick={onClose}>
      <div
        className="terms-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="termsTitle"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="terms-head">
          <p className="eyebrow">MVP Creators Club</p>
          <h2 id="termsTitle">Terms &amp; Conditions</h2>
          <button ref={closeRef} type="button" className="terms-close" onClick={onClose} aria-label="Close terms">
            Close
          </button>
        </div>
        <div className="terms-body">
          <h3>Application &amp; Good-Faith Standard</h3>
          <p>
            The MVP Creators Club is an invite and application-reviewed program for genuine athletes and creators in the
            United States, Australia, and Canada. Submitting an application does not guarantee a place. Modest Vintage
            Player approves or declines every application at its sole discretion.
          </p>
          <h3>45-Day Content Commitment</h3>
          <p>
            The Stage 1 Creator Pack may include any mix of eligible items totalling US$250 RRP or under.
            Approved Stage 1 creators must upload 5 unique in-use stills and 1 unboxing, reaction, or product-in-use video
            of at least 30 seconds within 45 days of delivery, through the Creator Hub. Videos can be raw or pre-edited.
            No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays.
          </p>
          <h3>No Resale / Non-Delivery</h3>
          <p>
            Gifted gear is strictly for personal athletic and content use. It may not be resold, auctioned, or transferred.
            Failing to deliver Stage 1 content in good faith results in permanent removal from the MVP Creators Club and
            ineligibility for Stage 2 bags, 3–6 month paid contracts for content creation, or future drops.
          </p>
          <h3>Content Licence &amp; Paid Ad Bonus</h3>
          <p>
            MVP receives indefinite organic usage rights across MVP channels and the website, and a 12-month paid
            advertising licence. A flat US$200 Paid Ad Bonus is paid if an asset graduates from testing and scales past
            US$1,000 in paid ad spend. The bonus does not apply to organic use or initial ad testing.
          </p>
          <h3>Affiliate Rules &amp; Payouts</h3>
          <p>
            Approved creators receive a personal 10% follower code and 15% commission, tracked in the MVP Creator Hub.
            Commissions are held for 30 days and paid monthly to the PayPal or Wise email saved in the Hub. Self-referrals,
            coupon-aggregator posting, and paid search bidding on MVP brand terms are not permitted.
          </p>
          <h3>Formal Agreement on Approval</h3>
          <p>
            Approved creators sign the Stage 1 Agreement inside the Creator Hub before any gear ships. These terms sit
            alongside that agreement and the program rules published on this page.
          </p>
        </div>
      </div>
    </div>
  );
}
