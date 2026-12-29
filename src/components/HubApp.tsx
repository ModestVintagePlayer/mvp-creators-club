"use client";

import { FormEvent, useEffect, useState } from "react";
import type { CatalogProduct } from "@/lib/catalog";
import { GIFT_CANCELLED, GIFT_DECLINED, giftHubStatus, giftOrderOpen } from "@/lib/gifts";
import { bagItemKey, bagItemQuantity, bagTotalUsd, formatUsd, parseStage1Bag, STAGE1_BAG_LIMIT_USD, type Stage1BagItem } from "@/lib/creator-bag";
import { normalizeProvinceCode, regionsForCountry } from "@/lib/shipping";
import { giftLabel, matchVariant, needsVariantChoice } from "@/lib/variants";
import { CreatorAgreementPanel } from "./CreatorAgreementPanel";
import { HubInstagramEmbed, HubLookbook } from "./HubLookbook";
import { KitAllowance, Stage1BagPicker, Stage1OrderSummary } from "./Stage1BagPicker";
import { VariantFields } from "./VariantFields";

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
  orders: { id: string; stage: string; product_title: string; product_image: string | null; shopify_order_ref: string | null; shopify_order_id: string | null; status: string; tracking_number: string | null; mode: string; variant_title: string | null; bag_json: string | null; shipping_address: string | null; created_at: string }[];
  uploads: { id: string; kind: string; title: string; status: string; mime_type: string; created_at: string; scaled_paid_ad?: boolean }[];
  catalog: CatalogProduct[];
  instagramEmbedUrl: string | null;
};

export function HubApp() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [expiredLink, setExpiredLink] = useState(false);
  const [hub, setHub] = useState<HubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [signedName, setSignedName] = useState("");
  const [justSigned, setJustSigned] = useState(false);
  const [kitOpen, setKitOpen] = useState(false);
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
  const [uploadProgress, setUploadProgress] = useState("");

  async function refresh() {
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
    const response = await fetch("/api/hub/payout-method", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: payoutMethod, email: payoutEmail }),
    });
    const data = await response.json();
    setPayoutNotice(response.ok ? "Payout method saved." : data.error || "Could not save payout method.");
    await refresh();
  }

  useEffect(() => {
    setExpiredLink(new URLSearchParams(window.location.search).get("error") === "link");
    refresh().finally(() => setLoading(false));
  }, []);

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    if (!email.includes("@")) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const response = await fetch("/api/hub/magic", {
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
    await fetch("/api/hub/logout", { method: "POST" });
    setHub(null);
    setSent(false);
  }

  async function afterSigned() {
    setJustSigned(true);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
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
        const response = await fetch("/api/hub/order", {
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
        setNotice(response.ok ? (data.message || "Order confirmed.") : data.error || "The order could not be confirmed.");
        if (response.ok) setCheckoutStep(1);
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
    const response = await fetch("/api/hub/order", {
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

  async function uploadFiles(kind: "stills" | "video", files: FileList | null) {
    const list = files ? Array.from(files) : [];
    if (list.length === 0) return;
    for (const file of list) {
      const ok = await uploadOne(kind, file);
      if (!ok) break;
    }
    await refresh();
  }

  async function uploadOne(kind: "stills" | "video", file: File): Promise<boolean> {
    setUploadProgress(`Preparing ${file.name}…`);
    const init = await fetch("/api/hub/upload/init", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type,
        byteSize: file.size,
        kind,
        title: kind === "video" ? "Product video" : "Product-in-use stills",
      }),
    });
    const started = await init.json();
    if (!init.ok) {
      setNotice(started.error || "Upload could not start.");
      setUploadProgress("");
      return false;
    }
    const chunkSize = Number(started.chunkSize) || 8 * 1024 * 1024;
    const total = Math.ceil(file.size / chunkSize);
    for (let index = 0; index < total; index += 1) {
      const chunk = file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize));
      let sent = false;
      for (let attempt = 0; attempt < 3 && !sent; attempt += 1) {
        setUploadProgress(`Uploading ${file.name} · ${Math.round(((index + (attempt ? 0 : 1)) / total) * 100)}%`);
        const response = await fetch("/api/hub/upload/chunk", {
          method: "POST",
          headers: {
            "content-type": "application/octet-stream",
            "x-upload-id": started.id,
            "x-chunk-index": String(index),
          },
          body: chunk,
        });
        sent = response.ok;
      }
      if (!sent) {
        setNotice("Upload failed. Please try again.");
        setUploadProgress("");
        return false;
      }
    }
    const complete = await fetch("/api/hub/upload/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: started.id }),
    });
    const data = await complete.json();
    setUploadProgress("");
    setNotice(complete.ok ? "Content uploaded for review." : data.error);
    return complete.ok;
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
      <header className={!hub ? "site-head site-head-login" : "site-head"}>
        <div className="wrap">
          <a className="site-logo" href="/" aria-label="Modest Vintage Player, back to the MVP Creators Club"><img src="/assets/mvp-wordmark-green.png" alt="Modest Vintage Player" /></a>
          {!hub ? (
            <div className="head-right"><a className="prog" href="/">MVP Creators Club</a></div>
          ) : (
            <div className="head-right"><button type="button" className="quiet" onClick={signOut}>Sign out</button></div>
          )}
        </div>
      </header>
      <main>
        {loading ? <p className="wrap" style={{ padding: "48px 0" }}>Loading…</p> : null}
        {!loading && !hub ? (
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

        {hub && onboardingAgreement ? (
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
                <div><dt>Your content</dt><dd>Within 45 days of delivery, upload 5 stills and 1 video of at least 30 seconds.</dd></div>
                <div><dt>Your earnings</dt><dd>Your 10% follower code and 15% commission unlock after you sign.</dd></div>
              </dl>
              {stage1Contract ? (
                <CreatorAgreementPanel
                  contractId={stage1Contract.id}
                  title={stage1Contract.title}
                  kind={stage1Contract.kind}
                  defaultName={hub.creator.full_name}
                  onSigned={afterSigned}
                />
              ) : (
                <p role="status">Preparing your agreement…</p>
              )}
            </div>
          </section>
        ) : null}

        {hub && onboardingWelcome ? (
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
                <button type="button" className="btn" onClick={() => { setKitOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Choose your Creator Kit</button>
              </article>
            </div>
          </section>
        ) : null}

        {hub && onboardingPack ? (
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
                      <button type="button" className="btn s2" disabled={stage1Bag.length === 0} onClick={() => { setNotice(""); setCheckoutStep(2); }}>Continue to shipping</button>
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
                        <button type="button" className="text-link" onClick={() => setCheckoutStep(1)}>Back to Creator Kit</button>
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

        {hub && !onboardingAgreement && !onboardingWelcome && !onboardingPack ? (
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
            {orderPlaced ? <HubLookbook /> : null}
            {orderPlaced ? (
            <section className="actions" aria-label="Creator Hub actions">
              <div className="wrap grid3">
                <article className="act">
                  <p className="num">01</p>
                  <h2>Upload Content</h2>
                  <p>Send clean stills or a video of at least 30 seconds from your phone or desktop. Stage 1 asks for 5 unique stills in use plus 1 unboxing or product-in-use video within 45 days.</p>
                  <label className="btn">Upload stills<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => uploadFiles("stills", e.target.files)} /></label>
                  <label className="btn outline" style={{ marginTop: 12 }}>Upload video<input type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => uploadFiles("video", e.target.files)} /></label>
                  {uploadProgress ? <p className="hint">{uploadProgress}</p> : null}
                </article>
                <article className="act act-code">
                  <p className="num">02</p>
                  <h2>Your Code</h2>
                  <p className="code-value">{hub.creator.discount_code || "Preparing your code"}</p>
                  {hub.creator.discount_code ? <button type="button" className="btn outline" onClick={() => copyValue("code", hub.creator.discount_code || "")}>{copied === "code" ? "Copied" : "Copy code"}</button> : null}
                </article>
                <article className="act act-compact">
                  <p className="num">03</p>
                  <h2>Ad Scale Cash Bonuses</h2>
                  <p>When MVP scales a piece of your submitted content in paid ads past US$1,000 in ad spend, you unlock a US$200 cash bonus.</p>
                  <p className="hint">{hub.uploads.filter((item) => item.scaled_paid_ad).length > 0 ? `${hub.uploads.filter((item) => item.scaled_paid_ad).length} bonus${hub.uploads.filter((item) => item.scaled_paid_ad).length === 1 ? "" : "es"} earned` : "No scaled ads yet"}</p>
                </article>
              </div>
            </section>
            ) : null}
            {orderPlaced ? (
              <section className="mine mine-uploads">
                <div className="wrap">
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

            <section className="mine">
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
                          <p className="mc-k">{stage1Order.shopify_order_ref ? `Order ${stage1Order.shopify_order_ref}` : "Order confirmed"}</p>
                          <p className="mc-title big">Your Stage 1 Creator Kit is confirmed.</p>
                          <p className="mc-meta"><span className={`dot${stage1Order.status === "delivered" ? " done" : ""}`} />{giftHubStatus(stage1Order.status, stage1Order.tracking_number)}</p>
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
                                <button type="button" className="text-link" onClick={() => setCheckoutStep(1)}>Back to Creator Kit</button>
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
                      {stage2Order ? <p className="mc-meta plain" style={{ marginTop: 16 }}>Stage 2 · {giftLabel(stage2Order.product_title, stage2Order.variant_title)} · {giftHubStatus(stage2Order.status, stage2Order.tracking_number)}{stage2Order.shopify_order_ref ? ` · ${stage2Order.shopify_order_ref}` : ""}</p> : null}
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
                          <a className="lnk" href={`/api/agreements/${contract.id}`} target="_blank" rel="noreferrer">View</a>
                          <a className="lnk faint" href={`/api/agreements/${contract.id}?download=1`}>Download</a>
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
                  <li className={hub.creator.stage === "s1" ? "current" : ""}><span className="lvl">Stage 1</span><h3>Creator Kit and your code</h3><p>Select a Creator Kit, then upload 5 stills and 1 video within 45 days. A public post is not required. Your code gives followers 10% off, and you earn 15% commission.</p></li>
                  <li className={hub.creator.stage === "s2" ? "current" : ""}><span className="lvl">Stage 2</span><h3>A larger kit, by invitation</h3><p>If Stage 1 content is complete, MVP may invite you to Stage 2, which includes Golf Bags and Heavy Punching Bags. Stage 2 is invite-only and at MVP&apos;s discretion.</p></li>
                  <li className={hub.creator.stage === "paid" ? "current" : ""}><span className="lvl">Stage 3</span><h3>Paid Ambassador Program</h3><p>{paidPartnershipLine}</p></li>
                </ol>
              </div>
            </section>

            <section className="strip">
              <div className="wrap cols">
                <div className="col"><h3>Your Content</h3><p>Stage 1 asks for 5 unique stills in use + 1 unboxing or product-in-use video (min. 30s, clean files) within 45 days.</p></div>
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
