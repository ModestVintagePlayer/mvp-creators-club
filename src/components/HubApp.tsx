"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { CatalogProduct } from "@/lib/catalog";
import { GIFT_CANCELLED, GIFT_DECLINED, giftHubStatus, giftOrderOpen } from "@/lib/gifts";
import { bagItemKey, bagItemQuantity, bagTotalUsd, formatUsd, parseStage1Bag, STAGE1_BAG_LIMIT_USD, type Stage1BagItem } from "@/lib/creator-bag";
import { normalizeProvinceCode, regionsForCountry } from "@/lib/shipping";
import { giftLabel, matchVariant, needsVariantChoice } from "@/lib/variants";
import { PREVIEW_CONTRACT_ID, PREVIEW_ORDER_ID, previewStepHref, type PreviewStep } from "@/lib/creator-preview";
import { hubFetch, setCreatorPreviewActive } from "@/lib/hub-guard";
import { BrandSummary } from "./BrandGuide";
import { ContentSubmit, type SubmittedUpload } from "./ContentSubmit";
import { CreatorAgreementPanel } from "./CreatorAgreementPanel";
import { CreatorPreviewBar } from "./CreatorPreviewBar";
import { HubInstagramEmbed, HubLookbook } from "./HubLookbook";
import { KitAllowance, Stage1BagPicker, Stage1OrderSummary } from "./Stage1BagPicker";
import { VariantFields } from "./VariantFields";
import { GiftTracking, giftTrackingVisible, parseFulfillments } from "./GiftTracking";

function kitHeading(stage: "Stage 1" | "Stage 2", status: string): string {
  if (status === "delivered") return `Your ${stage} Creator Kit has arrived.`;
  if (status === "shipped") return `Your ${stage} Creator Kit is on its way.`;
  return `Your ${stage} Creator Kit is confirmed.`;
}

type HubState = {
  creator: {
    id: string;
    full_name: string;
    email: string;
    stage: string;
    country: string;
    sports: string[];
    address_line: string;
    city: string | null;
    region: string | null;
    postcode: string | null;
    stage1_product_id: string | null;
    stage1_product_title: string | null;
    stage1_variant_id: string | null;
    stage1_variant_title: string | null;
    stage1_variant_options: string | null;
    stage1_bag_json: string | null;
    paid_duration_months: number | null;
    paid_retainer_terms: string | null;
    discount_code: string | null;
    discount_status: string | null;
    referral_link: string | null;
    payout_method: string | null;
    payout_email: string | null;
  };
  earnings: {
    totalOrders: number;
    pendingCents: number;
    approvedCents: number;
    paidCents: number;
    orders: { orderName: string; date: string; status: string; commissionCents: number; currency: string }[];
    payouts: { id: string; amount_cents: number; paid_at: string; reference_note: string | null }[];
  };
  contracts: { id: string; kind: string; title: string; reference: string; status: string; signed_at: string | null }[];
  agreementSigned?: boolean;
  orders: { id: string; stage: string; product_title: string; product_image: string | null; shopify_order_ref: string | null; shopify_order_id: string | null; status: string; tracking_number: string | null; tracking_url?: string | null; fulfillments_json?: unknown; mode: string; variant_title: string | null; bag_json: string | null; shipping_address: string | null; created_at: string; delivered_at?: string | null }[];
  uploads: { id: string; stage?: string; kind: string; title: string; filename?: string; status: string; mime_type: string; created_at: string; review_note?: string | null; scaled_paid_ad?: boolean }[];
  catalog: CatalogProduct[];
  instagramEmbedUrl: string | null;
  adminPreview?: boolean;
};

type PreviewPayload = {
  creator: HubState["creator"];
  catalog: HubState["catalog"];
  agreementTitle: string;
  agreementHtml: string;
  acceptanceSubject: string;
  acceptanceHtml: string;
};

export function HubApp({ previewStep = null }: { previewStep?: PreviewStep | null }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [expiredLink, setExpiredLink] = useState(false);
  const [hub, setHub] = useState<HubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [signedName, setSignedName] = useState("");
  const [justSigned, setJustSigned] = useState(previewStep === "welcome");
  const [kitOpen, setKitOpen] = useState(previewStep === "kit");
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);
  const [placing, setPlacing] = useState(false);
  const [shipping, setShipping] = useState({
    firstName: "",
    lastName: "",
    address1: "",
    address2: "",
    city: "",
    province: "",
    zip: "",
    phone: "",
  });
  const [stage2Pick, setStage2Pick] = useState("");
  const [stage1Bag, setStage1Bag] = useState<Stage1BagItem[]>([]);
  const [stage1Selections, setStage1Selections] = useState<Record<string, Record<string, string>>>({});
  const [stage2Selection, setStage2Selection] = useState<Record<string, string>>({});
  const [payoutMethod, setPayoutMethod] = useState("paypal");
  const [payoutEmail, setPayoutEmail] = useState("");
  const [copied, setCopied] = useState("");
  const [payoutNotice, setPayoutNotice] = useState("");
  const [previewPhase, setPreviewPhase] = useState<PreviewStep | null>(previewStep);
  const [previewPayload, setPreviewPayload] = useState<PreviewPayload | null>(null);
  const [previewSigned, setPreviewSigned] = useState(previewStep === "welcome" || previewStep === "kit" || previewStep === "hub");
  const [previewDelivered, setPreviewDelivered] = useState(previewStep === "hub");
  const [previewUploads, setPreviewUploads] = useState<SubmittedUpload[]>([]);
  const previewMode = Boolean(previewStep);
  const emailFrameRef = useRef<HTMLIFrameElement>(null);
  const [previewAgreementUrl, setPreviewAgreementUrl] = useState("");
  if (typeof window !== "undefined") setCreatorPreviewActive(previewMode);

  function applyPreviewStep(step: PreviewStep) {
    setPreviewPhase(step);
    setPreviewSigned(step === "welcome" || step === "kit" || step === "hub");
    setPreviewDelivered(step === "hub");
    setJustSigned(step === "welcome");
    setKitOpen(step === "kit" || step === "hub");
    setCheckoutStep(1);
    setNotice("");
    window.history.replaceState(null, "", previewStepHref(step));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function previewHubState(): HubState | null {
    if (!previewPayload || !previewPhase) return null;
    const signed = previewSigned || previewPhase === "welcome" || previewPhase === "kit" || previewPhase === "hub";
    const delivered = previewDelivered || previewPhase === "hub";
    const sampleProduct = previewPayload.catalog[0];
    return {
      creator: {
        ...previewPayload.creator,
        discount_code: signed ? previewPayload.creator.discount_code : null,
        referral_link: signed ? previewPayload.creator.referral_link : null,
        payout_method: payoutMethod === "paypal" && !payoutEmail ? previewPayload.creator.payout_method : payoutMethod,
        payout_email: payoutEmail || previewPayload.creator.payout_email,
      },
      earnings: { totalOrders: 0, pendingCents: 0, approvedCents: 0, paidCents: 0, orders: [], payouts: [] },
      contracts: [{
        id: PREVIEW_CONTRACT_ID,
        kind: "stage1",
        title: previewPayload.agreementTitle,
        reference: "PREVIEW",
        status: signed ? "signed" : "sent",
        signed_at: signed ? new Date().toISOString() : null,
      }],
      agreementSigned: signed,
      orders: delivered ? [{
        id: PREVIEW_ORDER_ID,
        stage: "s1",
        product_title: stage1Bag.length ? stage1Bag.map((item) => item.productTitle).join(" + ") : sampleProduct?.title || "Creator Kit preview",
        product_image: stage1Bag[0]?.productImage || sampleProduct?.image || null,
        shopify_order_ref: "PREVIEW",
        shopify_order_id: null,
        status: "shipped",
        tracking_number: "Sample",
        tracking_url: "https://www.ups.com/us/en/track",
        fulfillments_json: [
          {
            id: "preview_fulfillment_1",
            status: "SUCCESS",
            displayStatus: "IN_TRANSIT",
            createdAt: new Date().toISOString(),
            inTransitAt: new Date().toISOString(),
            estimatedDeliveryAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
            deliveredAt: null,
            tracking: [{ company: "UPS", number: "Sample", url: "https://www.ups.com/us/en/track" }],
          },
        ],
        mode: "preview",
        variant_title: null,
        bag_json: null,
        shipping_address: previewPayload.creator.address_line,
        created_at: new Date().toISOString(),
        delivered_at: new Date().toISOString(),
      }] : [],
      uploads: previewUploads,
      catalog: signed ? previewPayload.catalog : [],
      instagramEmbedUrl: null,
    };
  }

  async function refresh() {
    if (previewMode) {
      setHub(previewHubState());
      return;
    }
    const response = await fetch("/api/hub/me");
    if (!response.ok) {
      setHub(null);
      return;
    }
    const data = (await response.json()) as HubState;
    setHub(data);
    setSignedName(data.creator.full_name);
    const nameParts = data.creator.full_name.trim().split(/\s+/);
    setShipping((current) => ({
      firstName: current.firstName || nameParts[0] || "",
      lastName: current.lastName || nameParts.slice(1).join(" ") || "",
      address1: current.address1 || data.creator.address_line || "",
      address2: current.address2,
      city: current.city || data.creator.city || "",
      province: current.province || normalizeProvinceCode(data.creator.country, data.creator.region || "") || data.creator.region || "",
      zip: current.zip || data.creator.postcode || "",
      phone: current.phone,
    }));
    const storedBag = parseStage1Bag(data.creator.stage1_bag_json);
    const nextBag = storedBag.flatMap((item) => {
      const product = data.catalog.find((entry) => entry.id === item.productId);
      if (!product) return [];
      const variant =
        product.variants.find((entry) => entry.id === item.variantId) ||
        product.variants.find((entry) => entry.available) ||
        product.variants[0];
      return [{
        ...item,
        productTitle: product.title,
        productImage: product.image || item.productImage,
        variantId: variant?.id ?? item.variantId,
        variantTitle: variant && variant.title !== "Default" ? variant.title : item.variantTitle,
        variantOptions: variant?.options || item.variantOptions,
        shopifyVariantId: variant?.shopifyVariantId ?? product.shopifyVariantId ?? item.shopifyVariantId,
        rrpUsd: variant?.rrpUsd ?? product.rrpUsd ?? item.rrpUsd,
        quantity: bagItemQuantity(item),
      }];
    });
    setStage1Bag(nextBag);
    setStage1Selections(Object.fromEntries(nextBag.map((item) => [item.productId, item.variantOptions || {}])));
    setPayoutMethod(data.creator.payout_method || "paypal");
    setPayoutEmail(data.creator.payout_email || "");
  }

  async function copyValue(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setNotice("Copy failed. Select the text and copy it yourself.");
    }
  }

  async function savePayout(event: FormEvent) {
    event.preventDefault();
    const response = await hubFetch("/api/hub/payout-method", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: payoutMethod, email: payoutEmail }),
    });
    const data = await response.json();
    setPayoutNotice(response.ok ? (previewMode ? "Preview only. Nothing was saved." : "Payout method saved.") : data.error || "Could not save payout method.");
    if (!previewMode) await refresh();
  }

  useEffect(() => {
    setCreatorPreviewActive(previewMode);
    return () => setCreatorPreviewActive(false);
  }, [previewMode]);

  useEffect(() => {
    setExpiredLink(new URLSearchParams(window.location.search).get("error") === "link");
    if (!previewMode) {
      refresh().finally(() => setLoading(false));
      return;
    }
    fetch("/api/admin/creator-preview")
      .then(async (response) => {
        if (!response.ok) throw new Error("Preview could not be opened.");
        return response.json() as Promise<PreviewPayload>;
      })
      .then((payload) => {
        setPreviewPayload(payload);
        setSignedName(payload.creator.full_name);
        const nameParts = payload.creator.full_name.trim().split(/\s+/);
        setShipping({
          firstName: nameParts[0] || "",
          lastName: nameParts.slice(1).join(" ") || "",
          address1: payload.creator.address_line || "",
          address2: "",
          city: payload.creator.city || "",
          province: normalizeProvinceCode(payload.creator.country, payload.creator.region || "") || payload.creator.region || "",
          zip: payload.creator.postcode || "",
          phone: "5550100",
        });
        setPayoutMethod(payload.creator.payout_method || "paypal");
        setPayoutEmail(payload.creator.payout_email || "");
      })
      .catch(() => setNotice("Preview could not be opened."))
      .finally(() => setLoading(false));
  }, [previewMode]);

  useEffect(() => {
    if (!previewMode || !previewPayload) return;
    setHub(previewHubState());
    setSignedName(previewPayload.creator.full_name);
  }, [previewMode, previewPayload, previewPhase, previewSigned, previewDelivered, previewUploads, stage1Bag, payoutMethod, payoutEmail]);

  useEffect(() => {
    if (!previewPayload?.agreementHtml) {
      setPreviewAgreementUrl("");
      return;
    }
    const url = URL.createObjectURL(new Blob([previewPayload.agreementHtml], { type: "text/html" }));
    setPreviewAgreementUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [previewPayload?.agreementHtml]);

  function bindPreviewEmailFrame() {
    const doc = emailFrameRef.current?.contentDocument;
    if (!doc || doc.documentElement.dataset.previewBound === "1") return;
    doc.documentElement.dataset.previewBound = "1";
    doc.addEventListener("click", (event) => {
      const target = event.target as Element | null;
      const link = target?.closest?.("a");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      let url: URL;
      try {
        url = new URL(href, window.location.origin);
      } catch {
        return;
      }
      if (url.pathname.startsWith("/hub")) {
        event.preventDefault();
        applyPreviewStep("agreement");
        return;
      }
      event.preventDefault();
      window.open(url.href, "_blank", "noopener,noreferrer");
    });
  }

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    if (!email.includes("@")) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const response = await hubFetch("/api/hub/magic", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await response.json();
    setExpiredLink(false);
    if (window.location.search.includes("error=link")) {
      window.history.replaceState(null, "", "/hub");
    }
    setSent(true);
    setMessage(data.message || data.error || "");
  }

  async function signOut() {
    if (previewMode || hub?.adminPreview) {
      window.location.href = "/admin";
      return;
    }
    await hubFetch("/api/hub/logout", { method: "POST" });
    setHub(null);
    setSent(false);
  }

  async function afterSigned() {
    setJustSigned(true);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (previewMode) {
      setPreviewSigned(true);
      applyPreviewStep("welcome");
      return;
    }
    await refresh();
  }

  function shippingReady() {
    return Boolean(shipping.firstName && shipping.lastName && shipping.address1 && shipping.city && shipping.province && shipping.zip && shipping.phone);
  }

  async function placeOrder(stage: "s1" | "s2") {
    if (!shippingReady()) {
      setNotice("Please complete the shipping details before confirming the order.");
      return;
    }
    if (stage === "s1") {
      if (stage1Bag.length === 0) {
        setNotice("Please add at least one Stage 1 Creator Kit item.");
        return;
      }
      if (bagTotalUsd(stage1Bag) > STAGE1_BAG_LIMIT_USD) {
        setNotice("The Stage 1 Creator Kit must stay within the kit allowance.");
        return;
      }
      if (stage1Bag.some((item) => {
        const product = hub?.catalog.find((entry) => entry.id === item.productId);
        return product && needsVariantChoice(product) && !item.variantId;
      })) {
        setNotice("Please choose the hand, size, or weight for each Stage 1 Creator Kit item.");
        return;
      }
      setPlacing(true);
      try {
        const response = await hubFetch("/api/hub/order", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            stage,
            ...shipping,
            country: hub?.creator.country,
            items: stage1Bag.map((item) => ({ productId: item.productId, variantId: item.variantId || "", quantity: bagItemQuantity(item) })),
          }),
        });
        const data = await response.json().catch(() => ({} as { error?: string; message?: string }));
        setNotice(response.ok ? (previewMode ? "Preview order confirmed. Nothing was saved." : data.message || "Order confirmed.") : data.error || "The order could not be confirmed.");
        if (response.ok) setCheckoutStep(1);
        if (response.ok && previewMode) {
          setPreviewDelivered(true);
          applyPreviewStep("hub");
          setNotice("Preview order confirmed. Nothing was saved.");
          return;
        }
        await refresh();
      } catch {
        setNotice("The order could not be confirmed. Check your connection and try again.");
      } finally {
        setPlacing(false);
      }
      return;
    }
    const product = hub?.catalog.find((item) => item.id === stage2Pick);
    const variant = product ? matchVariant(product, stage2Selection) : undefined;
    if (product && needsVariantChoice(product) && (!variant || !variant.available)) {
      setNotice("Please choose the hand, size, or weight for this piece.");
      return;
    }
    setPlacing(true);
    const response = await hubFetch("/api/hub/order", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        stage,
        ...shipping,
        country: hub?.creator.country,
        productId: stage2Pick,
        variantId: variant?.id,
      }),
    });
    const data = await response.json();
    setPlacing(false);
    setNotice(response.ok ? (data.message || "Order confirmed.") : data.error);
    await refresh();
  }

  const stageLabel = hub?.creator.stage === "paid" ? "Stage 3 · Paid Ambassador Program" : hub?.creator.stage === "s2" ? "Stage 2 · Creator Kit" : "Stage 1 · Creator Kit";
  const stage1Order = hub?.orders.find((o) => o.stage === "s1" && giftOrderOpen(o.status));
  const stage2Order = hub?.orders.find((o) => o.stage === "s2" && giftOrderOpen(o.status));
  const stage1Declined = hub?.orders.find((o) => o.stage === "s1" && (o.status === GIFT_DECLINED || o.status === GIFT_CANCELLED));
  const stage2Declined = hub?.orders.find((o) => o.stage === "s2" && (o.status === GIFT_DECLINED || o.status === GIFT_CANCELLED));
  const openContract = hub?.contracts.find((c) => c.status !== "signed");
  const stage1Contract = hub?.contracts.find((c) => c.kind === "stage1");
  const stage1Signed = stage1Contract?.status === "signed" || Boolean(hub?.agreementSigned);
  const orderPlaced = Boolean(stage1Order);
  const onboardingAgreement = Boolean(hub && hub.creator.stage === "s1" && !stage1Signed);
  const onboardingWelcome = Boolean(hub && hub.creator.stage === "s1" && stage1Signed && !stage1Order && justSigned && !kitOpen);
  const onboardingPack = Boolean(hub && hub.creator.stage === "s1" && stage1Signed && !stage1Order && !onboardingWelcome);
  const paidPartnershipLine = "Our top creators may be invited into a paid partnership with MVP through the Paid Ambassador Program, with 3–6 month paid contracts for content creation.";
  const nextStepFirst = Boolean(hub && (!stage1Order || openContract));
  const regionOptions = regionsForCountry(hub?.creator.country || "US");
  const stage2Options = (hub?.catalog || []).filter((p) => p.stage2 && (hub?.creator.country === "US" || !p.usOnly));
  const stage2Product = hub?.catalog.find((item) => item.id === stage2Pick) || null;

  return (
    <>
      {previewMode && previewPhase ? <CreatorPreviewBar step={previewPhase} onStep={applyPreviewStep} /> : null}
      {!previewMode && hub?.adminPreview ? (
        <div className="preview-bar">
          <div className="preview-bar-row">
            <span>Previewing this creator</span>
            <a className="preview-back" href="/admin">Back to admin</a>
          </div>
        </div>
      ) : null}
      <header className={!hub ? "site-head site-head-login" : "site-head"}>
        <div className="wrap">
          <a className="site-logo" href="/" aria-label="Modest Vintage Player, back to the MVP Creators Club"><img src="/assets/mvp-wordmark-green.png" alt="Modest Vintage Player" /></a>
          {!hub ? (
            <div className="head-right"><a className="prog" href="/">MVP Creators Club</a></div>
          ) : (
            <div className="head-right">
              {previewMode || hub.adminPreview ? null : <button type="button" className="quiet" onClick={signOut}>Sign out</button>}
            </div>
          )}
        </div>
      </header>
      <main>
        {loading ? <p className="wrap" style={{ padding: "48px 0" }}>Loading…</p> : null}
        {previewMode && !loading && !previewPayload ? <p className="wrap" role="alert">{notice || "Preview could not be opened."}</p> : null}
        {previewMode && !loading && previewPhase === "email" && previewPayload ? (
          <section className="onboard preview-email">
            <div className="wrap">
              <p className="eyebrow">Acceptance email</p>
              <h1>{previewPayload.acceptanceSubject}</h1>
              <p className="onboard-lead">This is the acceptance email a newly approved creator receives. Nothing is sent in preview.</p>
              <iframe ref={emailFrameRef} className="preview-email-frame" title="Acceptance email" srcDoc={previewPayload.acceptanceHtml} onLoad={bindPreviewEmailFrame} />
              <button type="button" className="btn" onClick={() => applyPreviewStep("agreement")}>Review your agreement</button>
            </div>
          </section>
        ) : null}
        {!loading && !hub && !previewMode ? (
          <section className="login" aria-labelledby="loginTitle">
            <div className="login-side">
              <div className="login-card">
                <p className="eyebrow">Approved Creators</p>
                <h1 id="loginTitle">Creator<br /><em style={{ fontStyle: "italic", fontWeight: 400 }}>Hub</em></h1>
                {!sent ? (
                  <>
                    {expiredLink ? <p className="login-expired" role="status">That link has expired, request a new one.</p> : null}
                    <p className="helper">Enter your approved email address to receive a private sign-in link.</p>
                    <form className={invalid ? "invalid" : ""} onSubmit={sendLink} noValidate>
                      <label htmlFor="em">Email address</label>
                      <input type="email" id="em" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                      <p className="err">Please enter your approved email address.</p>
                      <button type="submit" className="btn">Send Sign-In Link</button>
                    </form>
                  </>
                ) : (
                  <div className="sent" role="status">
                    <span className="sent-mark" aria-hidden="true">✓</span>
                    <p className="sent-title">Sign-in request received</p>
                    <p className="sent-copy">{message}</p>
                    <button type="button" className="sent-again" onClick={() => { setSent(false); setEmail(""); }}>Use a different email</button>
                  </div>
                )}
                <p className="apply-note">Not on the team yet? <a href="https://www.modestvintageplayer.com/pages/creators-club">Apply here</a></p>
                <p className="login-foot-note">Private access for MVP athletes &amp; creators</p>
              </div>
            </div>
            <figure className="login-media">
              <img src="/assets/mvp-life-golf-glove-pocket.jpg" alt="White MVP cabretta golf glove with the brass MVP crest, tucked into a trouser pocket on the course" />
            </figure>
          </section>
        ) : null}

        {hub && onboardingAgreement && previewPhase !== "email" ? (
          <section className="onboard">
            <div className="wrap">
              <ol className="onboard-steps" aria-label="Onboarding progress">
                <li className="done">Accepted</li>
                <li className="current">Agreement</li>
                <li>Creator Kit</li>
              </ol>
              <p className="eyebrow">MVP Creator Partner</p>
              <h1>Welcome, {hub.creator.full_name}.</h1>
              <p className="onboard-lead">You have been accepted. Review the Partnership Agreement, then choose your Creator Kit.</p>
              <dl className="onboard-summary">
                <div><dt>Your kit</dt><dd>Choose a Creator Kit after you sign. Kit allowance up to US$250.</dd></div>
                <div><dt>Your content</dt><dd>Within 45 days of delivery, at least 5 photos and 1 video (30s+). You're welcome to share more.</dd></div>
                <div><dt>Your earnings</dt><dd>Your 10% follower code and 15% commission unlock after you sign.</dd></div>
              </dl>
              {stage1Contract ? (
                <CreatorAgreementPanel
                  contractId={stage1Contract.id}
                  title={stage1Contract.title}
                  kind={stage1Contract.kind}
                  defaultName={hub.creator.full_name}
                  onSigned={afterSigned}
                  agreementHtml={previewMode ? previewPayload?.agreementHtml : undefined}
                />
              ) : (
                <p role="status">Preparing your agreement…</p>
              )}
            </div>
          </section>
        ) : null}

        {hub && onboardingWelcome && previewPhase !== "email" ? (
          <section className="onboard">
            <div className="wrap partner-welcome">
              <ol className="onboard-steps" aria-label="Onboarding progress">
                <li className="done">Accepted</li>
                <li className="done">Agreement</li>
                <li>Creator Kit</li>
              </ol>
              <article className="welcome-card">
                <p className="eyebrow">MVP Creator Partner</p>
                <h1>Welcome to the partnership.</h1>
                <p className="onboard-lead">Your 10% follower code is ready. You earn 15% commission on the net product subtotal of orders placed with it.</p>
                <div className="welcome-code-row">
                  <p className="code-value">{hub.creator.discount_code || "Preparing your code"}</p>
                  {hub.creator.discount_code ? <button type="button" className="copy-inline" onClick={() => copyValue("code", hub.creator.discount_code || "")}>{copied === "code" ? "Copied" : "Copy"}</button> : null}
                </div>
                <div className="welcome-code-row">
                  <p className="partner-link">{hub.creator.referral_link || "Your referral link appears with your code."}</p>
                  {hub.creator.referral_link ? <button type="button" className="copy-inline" onClick={() => copyValue("link", hub.creator.referral_link || "")}>{copied === "link" ? "Copied" : "Copy"}</button> : null}
                </div>
                <p className="hub-partner-note">{paidPartnershipLine}</p>
                <BrandSummary compact />
                <button type="button" className="btn" onClick={() => { if (previewMode) applyPreviewStep("kit"); else { setKitOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); } }}>Choose your Creator Kit</button>
              </article>
            </div>
          </section>
        ) : null}

        {hub && onboardingPack && previewPhase !== "email" ? (
          <section className="onboard onboard-kit">
            <div className="wrap">
              <ol className="onboard-steps" aria-label="Onboarding progress">
                <li className="done">Accepted</li>
                <li className="done">Agreement</li>
                <li className="current">Creator Kit</li>
              </ol>
              <h1>Choose your Creator Kit.</h1>
              <p className="onboard-lead">Choose the pieces you will create content with.</p>
              {stage1Declined ? <p className="onboard-note">Your last Creator Kit order was {stage1Declined.status === "cancelled" ? "cancelled" : "declined"}.</p> : null}
              <article className="mc mc-bag">
                <div className="mc-body">
                  {checkoutStep === 1 ? (
                    <>
                      <Stage1BagPicker
                        products={hub.catalog}
                        items={stage1Bag}
                        selections={stage1Selections}
                        country={(hub.creator.country === "CA" || hub.creator.country === "AU" ? hub.creator.country : "US")}
                        sports={hub.creator.sports}
                        idPrefix="onboard-s1"
                        onChange={(next, nextSelections) => {
                          setStage1Bag(next);
                          setStage1Selections(nextSelections);
                        }}
                      />
                      <KitAllowance total={bagTotalUsd(stage1Bag)} />
                      {hub.creator.discount_code ? (
                        <p className="kit-code-line">Your code: {hub.creator.discount_code} · <button type="button" className="copy-inline" onClick={() => copyValue("code", hub.creator.discount_code || "")}>{copied === "code" ? "Copied" : "Copy"}</button></p>
                      ) : null}
                      <div className="kit-sticky">
                        <button type="button" className="btn s2" disabled={stage1Bag.length === 0} onClick={() => { setNotice(""); setCheckoutStep(2); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Continue to shipping</button>
                      </div>
                      {notice && checkoutStep === 1 ? <p className="kit-alert" role="alert">{notice}</p> : null}
                    </>
                  ) : (
                    <div className="checkout-grid">
                      <form className="ship-form" onSubmit={(event) => { event.preventDefault(); placeOrder("s1"); }}>
                        <p className="mc-k">Shipping Details</p>
                        <div className="ship-row">
                          <label>First name<input autoComplete="given-name" value={shipping.firstName} onChange={(e) => setShipping({ ...shipping, firstName: e.target.value })} /></label>
                          <label>Last name<input autoComplete="family-name" value={shipping.lastName} onChange={(e) => setShipping({ ...shipping, lastName: e.target.value })} /></label>
                        </div>
                        <label>Street address<input autoComplete="address-line1" value={shipping.address1} onChange={(e) => setShipping({ ...shipping, address1: e.target.value })} /></label>
                        <label>Apartment / suite<input autoComplete="address-line2" value={shipping.address2} onChange={(e) => setShipping({ ...shipping, address2: e.target.value })} /></label>
                        <div className="ship-row">
                          <label>City<input autoComplete="address-level2" value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} /></label>
                          <label>State / province
                            <select autoComplete="address-level1" value={shipping.province} onChange={(e) => setShipping({ ...shipping, province: e.target.value })}>
                              <option value="">Select</option>
                              {regionOptions.map((region) => <option key={region.code} value={region.code}>{region.name}</option>)}
                            </select>
                          </label>
                        </div>
                        <div className="ship-row">
                          <label>ZIP / postcode<input autoComplete="postal-code" value={shipping.zip} onChange={(e) => setShipping({ ...shipping, zip: e.target.value })} /></label>
                          <label>Country<input autoComplete="country" value={hub.creator.country === "CA" ? "Canada" : hub.creator.country === "AU" ? "Australia" : "United States"} readOnly /></label>
                        </div>
                        <label>Phone<input autoComplete="tel" value={shipping.phone} onChange={(e) => setShipping({ ...shipping, phone: e.target.value })} /></label>
                        <button type="button" className="text-link" onClick={() => { setCheckoutStep(1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Back to Creator Kit</button>
                      </form>
                      <div>
                        <Stage1OrderSummary
                          items={stage1Bag}
                          onRemove={(key) => setStage1Bag((current) => current.flatMap((item) => {
                            if (bagItemKey(item) !== key) return [item];
                            const quantity = bagItemQuantity(item) - 1;
                            return quantity > 0 ? [{ ...item, quantity }] : [];
                          }))}
                        />
                        <button type="button" className="btn s2 place-order" disabled={placing || stage1Bag.length === 0 || !shippingReady()} onClick={() => placeOrder("s1")}>{placing ? "Confirming…" : "Confirm order"}</button>
                        {notice && checkoutStep === 2 ? <p className="kit-alert" role="alert">{notice}</p> : null}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            </div>
          </section>
        ) : null}

        {hub && previewPhase !== "email" && !onboardingAgreement && !onboardingWelcome && !onboardingPack ? (
          <div className={nextStepFirst ? "hub-stack next-first" : "hub-stack"}>
            <section className="hub-intro">
              <div className="wrap">
                <p className="eyebrow">MVP Creator Hub</p>
                <h1>Welcome,<br /><em>{hub.creator.full_name.split(/\s+/)[0]}.</em></h1>
                <p className="sub">You are an MVP Creator Partner. Upload your latest shoots or check your personal code and payouts.</p>
                {hub.creator.stage === "s1" || hub.creator.stage === "s2" ? (
                  <p className="hub-partner-note">{paidPartnershipLine}</p>
                ) : null}
                <p className="club-note">MVP Creators Club includes early access to new drops and limited small-batch releases, and eligibility for Quarterly Creator Spotlights. A one-off US$200 bonus applies only when a piece of content scales past US$1,000 in paid ad spend.</p>
              </div>
            </section>
            {notice ? <p className="wrap" role="status">{notice}</p> : null}
            {orderPlaced ? (
              <nav className="hub-jump" aria-label="Hub sections">
                <a href="#brand" onClick={() => {
                  const guide = document.getElementById("brand");
                  if (guide instanceof HTMLDetailsElement) guide.open = true;
                }}>Brand</a>
                <a href="#content">Content</a>
                <a href="#earnings">Earnings</a>
                <a href="#order">Order</a>
              </nav>
            ) : null}
            {orderPlaced ? <HubLookbook /> : null}
            {orderPlaced ? (
              <ContentSubmit
                stage={hub.creator.stage}
                uploads={hub.uploads}
                sports={hub.creator.sports}
                deliveredAt={(hub.creator.stage === "s2" ? stage2Order?.delivered_at : stage1Order?.delivered_at) || null}
                onUploaded={refresh}
                onPreviewUpload={previewMode ? (upload) => setPreviewUploads((current) => [upload, ...current]) : undefined}
              />
            ) : null}
            {orderPlaced ? (
            <section className="actions actions-pair" aria-label="Code and bonuses">
              <div className="wrap grid2">
                <article className="act act-code">
                  <h2>Your Code</h2>
                  <p className="code-value">{hub.creator.discount_code || "Preparing your code"}</p>
                  {hub.creator.discount_code ? <button type="button" className="btn outline" onClick={() => copyValue("code", hub.creator.discount_code || "")}>{copied === "code" ? "Copied" : "Copy code"}</button> : null}
                </article>
                <article className="act act-compact">
                  <h2>Ad Scale Cash Bonuses</h2>
                  <p>When MVP scales a piece of your submitted content in paid ads past US$1,000 in ad spend, you unlock a US$200 cash bonus.</p>
                  <p className="hint">{hub.uploads.filter((item) => item.scaled_paid_ad).length > 0 ? `${hub.uploads.filter((item) => item.scaled_paid_ad).length} bonus${hub.uploads.filter((item) => item.scaled_paid_ad).length === 1 ? "" : "es"} earned` : "No scaled ads yet"}</p>
                </article>
              </div>
            </section>
            ) : null}
            {orderPlaced ? <HubInstagramEmbed embedUrl={hub.instagramEmbedUrl} /> : null}

            <section className="earnings" id="earnings" aria-labelledby="earningsTitle">
              <div className="wrap">
                <p className="eyebrow">Earnings &amp; Affiliate</p>
                <h2 id="earningsTitle">Your code, link, and <em>payouts</em></h2>
                <p className="earn-lead">Followers get 10% off. You earn 15% of the net product subtotal, excluding shipping and tax. Commissions stay pending for 30 days, then move to your approved balance for the monthly payout.</p>
                <div className="earn-grid">
                  <article className="mc">
                    <h3>10% Code</h3>
                    <p className="mc-title">{hub.creator.discount_code || "Preparing your code"}</p>
                    {hub.creator.discount_code ? <button type="button" className="btn outline" onClick={() => copyValue("code", hub.creator.discount_code || "")}>{copied === "code" ? "Copied" : "Copy code"}</button> : null}
                  </article>
                  <article className="mc">
                    <h3>Branded Link</h3>
                    <p className="earn-link">{hub.creator.referral_link ? hub.creator.referral_link.split("/").map((part, index) => <span key={`${part}-${index}`}>{index > 0 ? "/" : ""}{part}<wbr /></span>) : "Your referral link appears with your code."}</p>
                    {hub.creator.referral_link ? <button type="button" className="btn outline" onClick={() => copyValue("link", hub.creator.referral_link || "")}>{copied === "link" ? "Copied" : "Copy link"}</button> : null}
                  </article>
                </div>
                <div className="earn-stats">
                  <div><b>{hub.earnings?.totalOrders || 0}</b><span>Total Orders</span></div>
                  <div><b>{money(hub.earnings?.pendingCents || 0)}</b><span>Pending Commission</span></div>
                  <div><b>{money(hub.earnings?.approvedCents || 0)}</b><span>Approved Balance</span></div>
                  <div><b>{money(hub.earnings?.paidCents || 0)}</b><span>Total Paid</span></div>
                </div>
                <div className="earn-orders">
                  <h3>Recent attributed orders</h3>
                  {(hub.earnings?.orders || []).length === 0 ? <p className="mc-meta plain">No attributed orders yet.</p> : null}
                  <ul>
                    {(hub.earnings?.orders || []).length > 0 ? (
                      <li className="earn-head">
                        <span>Order</span>
                        <span>Date</span>
                        <span>Status</span>
                        <span>Commission</span>
                      </li>
                    ) : null}
                    {(hub.earnings?.orders || []).map((order) => (
                      <li key={`${order.orderName}-${order.date}`}>
                        <span data-label="Order">{order.orderName}</span>
                        <span data-label="Date">{new Date(order.date).toLocaleDateString()}</span>
                        <span data-label="Status">{order.status}</span>
                        <span data-label="Commission">{money(order.commissionCents)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <form className="earn-payout" onSubmit={savePayout}>
                  <h3>Payout Method</h3>
                  <label>Method
                    <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)}>
                      <option value="paypal">PayPal</option>
                      <option value="wise">Wise</option>
                    </select>
                  </label>
                  <label>PayPal or Wise email
                    <input type="email" value={payoutEmail} onChange={(e) => setPayoutEmail(e.target.value)} placeholder="you@example.com" />
                  </label>
                  <button type="submit" className="btn">Save Payout Method</button>
                  {payoutNotice ? <p className="earn-note" role="status">{payoutNotice}</p> : null}
                </form>
                {(hub.earnings?.payouts || []).length > 0 ? (
                  <div className="earn-orders">
                    <h3>Payout history</h3>
                    <ul>
                      {hub.earnings.payouts.map((payout) => (
                        <li key={payout.id}>
                          <span>{new Date(payout.paid_at).toLocaleDateString()}</span>
                          <span>{money(payout.amount_cents)}</span>
                          <span>{payout.reference_note || "Paid"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="mine" id="order">
              <div className="wrap">
                <div className="mine-head">
                  <p className="eyebrow">Your hub</p>
                  <p className="stage-pill">{stageLabel}</p>
                </div>
                {openContract ? (
                <article className="mc" style={{ marginBottom: 24 }}>
                    <h3>Partnership Agreement</h3>
                    <CreatorAgreementPanel
                      contractId={openContract.id}
                      title={openContract.title}
                      kind={openContract.kind}
                      defaultName={hub.creator.full_name}
                      onSigned={afterSigned}
                    />
                </article>
                ) : null}
                <article className="mc mc-bag">
                    <h3>My Creator Kit</h3>
                    <div className="mc-body">
                      {stage1Order ? (
                        <div className="order-confirmed">
                          <p className="mc-title big">{kitHeading("Stage 1", stage1Order.status)}</p>
                          {giftTrackingVisible(stage1Order.status) ? (
                            <GiftTracking orderRef={stage1Order.shopify_order_ref} status={stage1Order.status} fulfillments={parseFulfillments(stage1Order.fulfillments_json)} trackingNumber={stage1Order.tracking_number} trackingUrl={stage1Order.tracking_url} disableLinks={previewMode} />
                          ) : (
                            <>
                              <p className="mc-k">{stage1Order.shopify_order_ref ? `Order ${stage1Order.shopify_order_ref}` : "Order confirmed"}</p>
                              <p className="mc-meta"><span className={`dot${stage1Order.status === "delivered" ? " done" : ""}`} />{giftHubStatus(stage1Order.status, stage1Order.tracking_number)}</p>
                            </>
                          )}
                          <p className="mc-meta plain">Placed {stage1Order.created_at ? new Date(stage1Order.created_at).toLocaleString() : ""}</p>
                          <ul className="order-lines">
                            {(parseStage1Bag(stage1Order.bag_json).length > 0 ? parseStage1Bag(stage1Order.bag_json) : [{ productId: stage1Order.id, productTitle: stage1Order.product_title, productImage: stage1Order.product_image, variantId: null, variantTitle: stage1Order.variant_title, variantOptions: {}, shopifyVariantId: null, rrpUsd: 0, quantity: 1 }]).map((item) => (
                              <li key={bagItemKey(item)} className="order-line">
                                <span className="bag-chip-thumb">{item.productImage ? <img src={item.productImage} alt="" /> : null}</span>
                                <span className="bag-chip-copy">
                                  <span className="bag-chip-title">{giftLabel(item.productTitle, item.variantTitle)} × {bagItemQuantity(item)}</span>
                                  {item.rrpUsd ? <span className="bag-chip-price">US${formatUsd(item.rrpUsd * bagItemQuantity(item))}</span> : null}
                                </span>
                              </li>
                            ))}
                          </ul>
                          {stage1Order.shipping_address ? <p className="mc-meta plain order-ship">{stage1Order.shipping_address}</p> : null}
                          <p className="order-total"><span>Order Total</span><strong>$0.00</strong></p>
                        </div>
                      ) : (
                        <>
                          <p className="mc-title big">{checkoutStep === 1 ? "Select your Stage 1 Creator Kit." : "Confirm shipping."}</p>
                          {checkoutStep === 1 ? <p className="mc-meta plain">Any mix of eligible Stage 1 items. Mix Golf, Boxing &amp; MMA, Racquet Sports, Heritage Leather Balls, and Lifestyle. You may add the same piece more than once.</p> : null}
                          {stage1Declined ? <p className="mc-meta plain">The previous order was declined or cancelled. You can place the order again after checking sizing and shipping.</p> : null}
                          {checkoutStep === 1 ? (
                            <>
                              <Stage1BagPicker
                                products={hub.catalog}
                                items={stage1Bag}
                                selections={stage1Selections}
                                country={(hub.creator.country === "CA" || hub.creator.country === "AU" ? hub.creator.country : "US")}
                                sports={hub.creator.sports}
                                idPrefix="hub-s1"
                                onChange={(next, nextSelections) => {
                                  setStage1Bag(next);
                                  setStage1Selections(nextSelections);
                                }}
                              />
                              <KitAllowance total={bagTotalUsd(stage1Bag)} />
                              <button type="button" className="btn s2" disabled={stage1Bag.length === 0} onClick={() => setCheckoutStep(2)}>Continue to shipping</button>
                            </>
                          ) : (
                            <div className="checkout-grid">
                              <form className="ship-form" onSubmit={(event) => { event.preventDefault(); placeOrder("s1"); }}>
                                <p className="mc-k">Shipping Details</p>
                                <div className="ship-row">
                                  <label>First name<input autoComplete="given-name" value={shipping.firstName} onChange={(e) => setShipping({ ...shipping, firstName: e.target.value })} /></label>
                                  <label>Last name<input autoComplete="family-name" value={shipping.lastName} onChange={(e) => setShipping({ ...shipping, lastName: e.target.value })} /></label>
                                </div>
                                <label>Street address<input autoComplete="address-line1" value={shipping.address1} onChange={(e) => setShipping({ ...shipping, address1: e.target.value })} /></label>
                                <label>Apartment / suite<input autoComplete="address-line2" value={shipping.address2} onChange={(e) => setShipping({ ...shipping, address2: e.target.value })} /></label>
                                <div className="ship-row">
                                  <label>City<input autoComplete="address-level2" value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} /></label>
                                  <label>State / province
                                    <select autoComplete="address-level1" value={shipping.province} onChange={(e) => setShipping({ ...shipping, province: e.target.value })}>
                                      <option value="">Select</option>
                                      {regionOptions.map((region) => <option key={region.code} value={region.code}>{region.name}</option>)}
                                    </select>
                                  </label>
                                </div>
                                <div className="ship-row">
                                  <label>ZIP / postcode<input autoComplete="postal-code" value={shipping.zip} onChange={(e) => setShipping({ ...shipping, zip: e.target.value })} /></label>
                                  <label>Country<input autoComplete="country" value={hub.creator.country === "CA" ? "Canada" : hub.creator.country === "AU" ? "Australia" : "United States"} readOnly /></label>
                                </div>
                                <label>Phone<input autoComplete="tel" value={shipping.phone} onChange={(e) => setShipping({ ...shipping, phone: e.target.value })} /></label>
                                <button type="button" className="text-link" onClick={() => { setCheckoutStep(1); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Back to Creator Kit</button>
                              </form>
                              <div>
                                <Stage1OrderSummary
                                  items={stage1Bag}
                                  onRemove={(key) => setStage1Bag((current) => current.flatMap((item) => {
                                    if (bagItemKey(item) !== key) return [item];
                                    const quantity = bagItemQuantity(item) - 1;
                                    return quantity > 0 ? [{ ...item, quantity }] : [];
                                  }))}
                                />
                                <button type="button" className="btn s2 place-order" disabled={placing || stage1Bag.length === 0 || !shippingReady()} onClick={() => placeOrder("s1")}>{placing ? "Confirming…" : "Confirm order"}</button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                      {(hub.creator.stage === "s2" || hub.creator.stage === "paid") && !stage2Order ? (
                        <div style={{ marginTop: 18 }}>
                          <p className="mc-k gold">Stage 2 · Creator Kit</p>
                          <p className="mc-title">Choose a premium MVP piece.</p>
                          <p className="mc-meta plain">Stage 2 is invite-only, after Stage 1 content is complete. It includes Golf Bags and Heavy Punching Bags.</p>
                          {stage2Declined ? <p className="mc-meta plain">The previous Stage 2 order was declined. You can place the order again.</p> : null}
                          <select value={stage2Pick} onChange={(e) => { setStage2Pick(e.target.value); setStage2Selection({}); }} style={{ width: "100%", minHeight: 48, marginTop: 8 }}>
                            <option value="">Select a Stage 2 piece</option>
                            {stage2Options.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                          </select>
                          {stage2Product ? (
                            <VariantFields product={stage2Product} selection={stage2Selection} onChange={setStage2Selection} idPrefix="hub-s2" />
                          ) : null}
                          <div className="ship-form" style={{ marginTop: 16 }}>
                            <p className="mc-k">Shipping Details</p>
                            <div className="ship-row">
                              <label>First name<input autoComplete="given-name" value={shipping.firstName} onChange={(e) => setShipping({ ...shipping, firstName: e.target.value })} /></label>
                              <label>Last name<input autoComplete="family-name" value={shipping.lastName} onChange={(e) => setShipping({ ...shipping, lastName: e.target.value })} /></label>
                            </div>
                            <label>Street address<input autoComplete="address-line1" value={shipping.address1} onChange={(e) => setShipping({ ...shipping, address1: e.target.value })} /></label>
                            <label>Apartment / suite<input autoComplete="address-line2" value={shipping.address2} onChange={(e) => setShipping({ ...shipping, address2: e.target.value })} /></label>
                            <div className="ship-row">
                              <label>City<input autoComplete="address-level2" value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} /></label>
                              <label>State / province
                                <select autoComplete="address-level1" value={shipping.province} onChange={(e) => setShipping({ ...shipping, province: e.target.value })}>
                                  <option value="">Select</option>
                                  {regionOptions.map((region) => <option key={region.code} value={region.code}>{region.name}</option>)}
                                </select>
                              </label>
                            </div>
                            <div className="ship-row">
                              <label>ZIP / postcode<input autoComplete="postal-code" value={shipping.zip} onChange={(e) => setShipping({ ...shipping, zip: e.target.value })} /></label>
                              <label>Phone<input autoComplete="tel" value={shipping.phone} onChange={(e) => setShipping({ ...shipping, phone: e.target.value })} /></label>
                            </div>
                          </div>
                          <button type="button" className="btn s2" disabled={placing || !stage2Pick || !shippingReady()} onClick={() => placeOrder("s2")}>{placing ? "Confirming…" : "Confirm order"}</button>
                        </div>
                      ) : null}
                      {stage2Order ? (
                        <div style={{ marginTop: 16 }}>
                          <p className="mc-title">{kitHeading("Stage 2", stage2Order.status)}</p>
                          <p className="mc-meta plain">{giftLabel(stage2Order.product_title, stage2Order.variant_title)}</p>
                          {giftTrackingVisible(stage2Order.status) ? (
                            <GiftTracking orderRef={stage2Order.shopify_order_ref} status={stage2Order.status} fulfillments={parseFulfillments(stage2Order.fulfillments_json)} trackingNumber={stage2Order.tracking_number} trackingUrl={stage2Order.tracking_url} disableLinks={previewMode} />
                          ) : (
                            <p className="mc-meta"><span className={`dot${stage2Order.status === "delivered" ? " done" : ""}`} />{giftHubStatus(stage2Order.status, stage2Order.tracking_number)}{stage2Order.shopify_order_ref ? ` · ${stage2Order.shopify_order_ref}` : ""}</p>
                          )}
                        </div>
                      ) : null}
                    </div>
                </article>

                <div className="mine-grid mine-grid-secondary">
                  {!orderPlaced ? (
                  <article className="mc">
                    <h3>My Uploaded Content</h3>
                    <ul className="clist">
                      {hub.uploads.length === 0 ? <li><p className="mc-meta plain">No content uploaded yet.</p></li> : null}
                      {hub.uploads.map((item) => (
                        <li key={item.id}>
                          <div>
                            <p className="mc-title">{item.title}</p>
                            <p className="mc-meta plain"><a className="lnk" href={`/api/files/${item.id}`}>Preview</a></p>
                          </div>
                          <span className={`status${item.status === "approved" ? " ok" : ""}`}>{item.scaled_paid_ad ? "Scaled Paid Ad · US$200 Bonus Earned" : item.status === "approved" ? "Approved" : item.status === "changes" ? "Revisions Requested" : "Pending Review"}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                  ) : null}

                  {!openContract ? (
                  <article className="mc">
                    <h3>Partnership Agreement</h3>
                    {hub.contracts.map((contract) => (
                      <div key={contract.id} style={{ marginBottom: 16 }}>
                        <div className="agr">
                          <div>
                            <p className="mc-title">{contract.title}</p>
                            <p className="mc-meta"><span className={`dot${contract.status === "signed" ? " done" : ""}`} />{contract.status === "signed" ? `Signed ${contract.signed_at ? new Date(contract.signed_at).toLocaleDateString() : ""}` : "Awaiting signature"}</p>
                          </div>
                        </div>
                        <p className="mc-foot">
                          <a className="lnk" href={previewMode && previewAgreementUrl ? previewAgreementUrl : `/api/agreements/${contract.id}`} target="_blank" rel="noreferrer">View</a>
                          <a className="lnk faint" href={previewMode && previewAgreementUrl ? previewAgreementUrl : `/api/agreements/${contract.id}?download=1`} download={previewMode ? "preview-agreement.html" : undefined}>Download</a>
                        </p>
                      </div>
                    ))}
                    {hub.creator.stage === "paid" ? <p className="mc-meta plain">Paid program: {hub.creator.paid_duration_months || 3} months. {hub.creator.paid_retainer_terms}</p> : null}
                  </article>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="ladder">
              <div className="wrap">
                <p className="eyebrow center">How the partnership works</p>
                <ol>
                  <li className={hub.creator.stage === "s1" ? "current" : ""}><span className="lvl">Stage 1</span><h3>Creator Kit and your code</h3><p>Select a Creator Kit, then within 45 days upload at least 5 photos and 1 video (30s+). You're welcome to share more. A public post is not required. Your code gives followers 10% off, and you earn 15% commission.</p></li>
                  <li className={hub.creator.stage === "s2" ? "current" : ""}><span className="lvl">Stage 2</span><h3>A larger kit, by invitation</h3><p>If Stage 1 content is complete, MVP may invite you to Stage 2, which includes Golf Bags and Heavy Punching Bags. Stage 2 is invite-only and at MVP&apos;s discretion.</p></li>
                  <li className={hub.creator.stage === "paid" ? "current" : ""}><span className="lvl">Stage 3</span><h3>Paid Ambassador Program</h3><p>{paidPartnershipLine}</p></li>
                </ol>
              </div>
            </section>

            <section className="strip">
              <div className="wrap cols">
                <div className="col"><h3>Your Content</h3><p>Within 45 days of delivery, at least 5 photos and 1 video (30s+). You're welcome to share more.</p></div>
                <div className="col"><h3>Brand &amp; Disclosure</h3><p>Real MVP photography and footage only. Please disclose your MVP partnership on sponsored posts. Content licence: indefinite for organic and website use; 12 months for paid advertising.</p></div>
                <div className="col"><h3>Questions?</h3><p>Need sizing help, a shipping update, or shoot notes? Email us at <a href="mailto:info@themvp.co.nz">info@themvp.co.nz</a>.</p></div>
              </div>
            </section>
          </div>
        ) : null}
      </main>
      <footer>Modest Vintage Player &nbsp;·&nbsp; MVP Creators Club</footer>
    </>
  );
}

function money(cents: number): string {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}
