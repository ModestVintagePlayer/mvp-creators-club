"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { SPORT_NAMES, type CatalogProduct, type Region, type Sport } from "@/lib/catalog";
import {
  bagLabel,
  isStage1Eligible,
  stage1AddBlockReason,
  type Stage1BagItem,
} from "@/lib/creator-bag";
import { matchVariant, needsVariantChoice } from "@/lib/variants";
import { Stage1BagSummary } from "./Stage1BagPicker";
import { TermsModal } from "./TermsModal";
import { VariantFields } from "./VariantFields";

const SPORTS: Sport[] = ["golf", "boxing", "racquet", "lifestyle"];
const REGIONS: Region[] = ["US", "CA", "AU"];

export function WelcomeApp() {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [catalogNote, setCatalogNote] = useState("");
  const [sports, setSports] = useState<Sport[]>(["golf"]);
  const [region, setRegion] = useState<Region>("US");
  const [bagItems, setBagItems] = useState<Stage1BagItem[]>([]);
  const [selections, setSelections] = useState<Record<string, Record<string, string>>>({});
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((data) => {
        setProducts(data.products || []);
        setCatalogNote(data.note || "");
        setBagItems([]);
      })
      .catch(() => setCatalogNote("The catalog could not be loaded."));
  }, []);

  const selected = bagItems[0] ? products.find((p) => p.id === bagItems[0].productId) || null : null;

  const visible = useMemo(() => {
    const sportsToShow = SPORTS.filter((sport) => sports.includes(sport) || products.some((p) => p.sport === sport && isStage1Eligible(p)));
    return sportsToShow.map((sport) => ({
      sport,
      open: products.filter((p) => p.sport === sport && isStage1Eligible(p)),
      locked: products.filter((p) => p.sport === sport && p.stage2),
    }));
  }, [products, sports]);

  function bagItemFromProduct(product: CatalogProduct, selection: Record<string, string>): Stage1BagItem | null {
    const variant = needsVariantChoice(product) ? matchVariant(product, selection) : product.variants.find((entry) => entry.available) || product.variants[0];
    if (needsVariantChoice(product) && (!variant || !variant.available)) return null;
    return {
      productId: product.id,
      productTitle: product.title,
      productImage: product.image || null,
      variantId: variant?.id ?? null,
      variantTitle: variant && variant.title !== "Default" ? variant.title : null,
      variantOptions: variant?.options || {},
      shopifyVariantId: variant?.shopifyVariantId ?? product.shopifyVariantId ?? null,
      rrpUsd: variant?.rrpUsd ?? product.rrpUsd ?? 0,
      quantity: 1,
    };
  }

  function toggleSport(sport: Sport) {
    setSports((current) => {
      if (current.includes(sport)) return current.length > 1 ? current.filter((s) => s !== sport) : current;
      return [...current, sport];
    });
  }

  function chooseRegion(next: Region) {
    setRegion(next);
    if (next !== "US") {
      setBagItems((current) => current.filter((item) => {
        const product = products.find((entry) => entry.id === item.productId);
        return !product?.usOnly;
      }));
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!termsAccepted) {
      setError("Please read and agree to the MVP Creators Club Terms & Conditions.");
      return;
    }
    if (bagItems.length === 0) {
      setError("Please add at least one Stage 1 Creator Pack item.");
      return;
    }
    if (bagItems.some((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return product && needsVariantChoice(product) && !item.variantId;
    })) {
      setError("Please choose the hand, size, or weight for each Stage 1 Creator Bag item.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          address: form.get("address"),
          country: form.get("country"),
          sports,
          instagram: form.get("instagram"),
          tiktok: form.get("tiktok"),
          youtube: form.get("youtube"),
          links: form.get("links"),
          notes: form.get("notes"),
          product_id: bagItems[0]?.productId || "",
          variant_id: bagItems[0]?.variantId || "",
          items: bagItems.map((item) => ({ productId: item.productId, variantId: item.variantId || "", quantity: item.quantity || 1 })),
          termsAccepted: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The application could not be sent.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The application could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="site-head">
        <div className="wrap">
          <img src="/assets/mvp-wordmark-green.png" alt="Modest Vintage Player" />
          <div className="head-right">
            <span className="prog">MVP Creators Club</span>
            <a className="amb-login" href="/hub">Creator Hub</a>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="top">
          <div className="wrap">
            <div className="hero-copy">
              <p className="eyebrow">MVP Creators Club &nbsp;·&nbsp; USA &nbsp;·&nbsp; AU &nbsp;·&nbsp; CA</p>
              <h1>Join the MVP<br /><em>Creators Club.</em></h1>
              <p className="lede">Apply to partner with Modest Vintage Player. There is nothing to pay to join — once approved, choose a gifted gear pack tailored to your sport, share your code with your followers, and earn on every order.</p>
              <div className="hero-cta">
                <a className="btn" href="#apply">Apply to join</a>
                <a className="textlink" href="#how">How it works</a>
              </div>
              <ul className="hero-perks">
                <li><span className="perk-label">15% commission</span><span className="perk-copy">Earned on every qualifying order using your personal code, held for 30 days, then paid monthly from your Creator Hub.</span></li>
                <li><span className="perk-label">10% off for your followers</span><span className="perk-copy">Your own shareable storewide code so your audience saves on handcrafted MVP gear.</span></li>
                <li><span className="perk-label">Tailored gifted gear pack</span><span className="perk-copy">Pick your own Stage 1 kit from live in-stock gear for your sport, with Stage 2 Golf &amp; Punching Bags and 3–6 month paid contracts for content creation unlocked as you deliver.</span></li>
                <li><span className="perk-label">US$200 paid ad bonus</span><span className="perk-copy">A flat cash bonus whenever your content graduates from testing and scales past US$1,000 in paid ad spend.</span></li>
              </ul>
            </div>
            <figure className="hero-media">
              <img src="/assets/hero-dopp-bag-walk.jpg" alt="MVP athlete walking through a brick loft carrying a heritage brown leather dopp bag, beside a leather punching bag" />
            </figure>
          </div>
        </section>

        <section className="steps" id="how">
          <div className="wrap">
            <div className="sec-head">
              <p className="eyebrow">How it works</p>
              <h2>Four simple steps.</h2>
              <p>Everything is handled online, from your invitation to your first payout.</p>
            </div>
            <ol>
              <li><div className="n">01</div><h3>Accept &amp; sign</h3><p>Complete a short application, then sign your creator agreement electronically once you are approved. It sets out your content, your commission and how we may use your content.</p></li>
              <li><div className="n">02</div><h3>Build your Stage 1 Creator Bag</h3><p>Choose any mix of eligible Stage 1 items totalling US$250 RRP or under. Mix Golf, Boxing &amp; MMA, Racquet Sports, Heritage Leather Balls, and Lifestyle pieces. We set up your personal code, 10% off for your followers, and send your Stage 1 Creator Bag to you.</p></li>
              <li><div className="n">03</div><h3>Shoot &amp; drop your content</h3><p>Upload 5 unique stills of the product in use plus 1 unboxing &amp; reaction video or 1 product-in-use video (min. 30 seconds) within 45 days of receiving your gear. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays. No public social post required.</p></li>
              <li><div className="n">04</div><h3>Unlock your Stage 2 gift</h3><p>Once your Stage 1 content and agreement are complete, your larger-value Stage 2 gift unlocks, including Golf Bags and Heavy Punching Bags. Share your code and earn 15% commission, tracked and paid automatically.</p></li>
            </ol>
          </div>
        </section>

        <section id="code">
          <div className="wrap code">
            <div>
              <p className="eyebrow">Your code, your cut</p>
              <h2>Share the kit.<br />Earn on every order.</h2>
              <p className="lede">Your personal code gives your followers 10% off, and earns you 15% commission on every order placed with it. Your sales, gifting and payouts are tracked automatically, so there is nothing to reconcile.</p>
              <div className="big">
                <div><b>15%</b><span>Commission for you on every order through your code</span></div>
                <div><b>10%</b><span>Off for your followers when they shop with your code</span></div>
              </div>
              <p className="note">Content licence: indefinite for organic and website use; 12 months for paid advertising. No exclusivity and no product protection clauses.</p>
              <p className="note">US$200 paid ad feature bonus: a one-off cash bonus when a piece of your content scales past US$1,000 in MVP paid ad spend. It does not apply to organic social or website use, or to initial ad testing.</p>
            </div>
            <div>
              <ol className="ladder">
                <li><div className="lvl">Stage 1</div><div><h3>Starter Creator Bag + 15% Commission</h3><p>Any mix of eligible items totalling US$250 RRP or under. 5 unique stills in use + 1 unboxing &amp; reaction or product-in-use video (min. 30s) within 45 days of receiving your gear. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays. No public post required — posting with your 10% follower code is optional to earn 15% commission.</p></div></li>
                <li><div className="lvl">Stage 2</div><div><h3>Larger-Value Gift Unlock</h3><p>Unlocked by MVP invite after Stage 1 completion. Opens Golf Bags and Punching Bags. Deliverables: 5 unique images + 1 tagged social post + 1 video (min. 30s) within 45 days of receiving your gear. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays.</p></div></li>
                <li><div className="lvl">Stage 3</div><div><h3>Paid Ambassador Program (3–6 months)</h3><p>Invite-only 3–6 month paid contracts for content creation for standout creators, at MVP&apos;s discretion.</p></div></li>
              </ol>
            </div>
          </div>
        </section>

        <section className="club" id="club">
          <div className="wrap">
            <div className="club-head">
              <p className="eyebrow">MVP Creators Club</p>
              <h2>For approved creators.</h2>
            </div>
            <ol>
              <li><span>01</span><h3>Early access</h3><p>See new drops and limited small-batch releases before the public.</p></li>
              <li><span>02</span><h3>Quarterly spotlights</h3><p>Eligibility for Quarterly Creator Spotlights on MVP&apos;s Instagram and Journal.</p></li>
              <li><span>03</span><h3>Priority path</h3><p>Fast-track consideration for Stage 2 Golf Bags and Punching Bags, and Stage 3 3–6 month paid contracts for content creation.</p></li>
            </ol>
          </div>
        </section>

        <section className="pack" id="pack">
          <div className="wrap">
            <div className="sec-head">
              <p className="eyebrow">Build your tailored pack</p>
              <h2>Choose your sport.<br />Build your Stage 1 Creator Bag.</h2>
              <p>Your Stage 1 Creator Bag can include any mix of eligible items totalling US$250 RRP or under. Mix and match across Golf, Boxing &amp; MMA, Racquet Sports, Heritage Leather Balls, and Lifestyle, including more than one of the same piece.</p>
            </div>
            <div className="stages">
              <div><b>Stage 1</b><p><strong>Add any mix of eligible Stage 1 items</strong> totalling US$250 RRP or under. The bag ships once your application is approved, your agreement is signed, and you place the order in the Creator Hub.</p></div>
              <div><b>Stage 2</b><p><strong>Unlock the rest of your pack</strong>, including Golf Bags and Heavy Punching Bags, once your Stage 1 content and agreement are complete.</p></div>
            </div>
            <div className="selrow">
              <div className="sportsel">
                <span className="lbl" id="sportLbl">Your sport(s)</span>
                <div className="pills" role="group" aria-labelledby="sportLbl">
                  {SPORTS.map((sport) => (
                    <button key={sport} type="button" className="pill" aria-pressed={sports.includes(sport)} onClick={() => toggleSport(sport)}>
                      <span className="tick" aria-hidden="true">✓</span>{SPORT_NAMES[sport]}
                    </button>
                  ))}
                </div>
                <p className="hint">Select one or more sports. Your selection carries through to your application.</p>
              </div>
              <div className="regionsel">
                <span className="lbl" id="regionLbl">Shipping region</span>
                <div className="pills rpills" role="group" aria-labelledby="regionLbl">
                  {REGIONS.map((code) => (
                    <button key={code} type="button" className="pill" aria-pressed={region === code} onClick={() => chooseRegion(code)}>
                      {code === "US" ? "United States" : code === "CA" ? "Canada" : "Australia"}
                    </button>
                  ))}
                </div>
                <p className="hint">Stage 1 is currently open to US, AU, and CA creators.</p>
              </div>
            </div>
            <p className="region-note">
              {region === "US"
                ? "Shipping to United States: every piece shown is available."
                : `Shipping to ${region === "CA" ? "Canada" : "Australia"}: padel and pickleball racquets and MMA gloves are available for US shipping only.`}
            </p>
            {catalogNote ? <p className="pack-note">{catalogNote}</p> : null}
            <Stage1BagSummary items={bagItems} />
            <div className="grid" aria-live="polite">
              {visible.map((group) => (
                <div key={group.sport} style={{ display: "contents" }}>
                  {group.open.length > 0 ? <div className="grp">{SPORT_NAMES[group.sport]} · Stage 1</div> : null}
                  {group.open.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      region={region}
                      selected={bagItems.some((item) => item.productId === product.id)}
                      blockedReason={stage1AddBlockReason(product, bagItems, products, region)}
                      selection={selections[product.id] || {}}
                      onSelection={(next) => {
                        setSelections((current) => ({ ...current, [product.id]: next }));
                        if (bagItems.some((item) => item.productId === product.id)) {
                          const nextItem = bagItemFromProduct(product, next);
                          if (nextItem) {
                            setBagItems((current) => current.map((item) => (item.productId === product.id ? { ...nextItem, quantity: item.quantity || 1 } : item)));
                          }
                        }
                      }}
                      onSelect={() => {
                        const nextItem = bagItemFromProduct(product, selections[product.id] || {});
                        if (!nextItem) return;
                        setBagItems((current) => {
                          const existing = current.find((item) => item.productId === product.id && item.variantId === nextItem.variantId);
                          if (existing) {
                            return current.map((item) => (item === existing ? { ...item, quantity: (item.quantity || 1) + 1 } : item));
                          }
                          return [...current, nextItem];
                        });
                      }}
                      onClear={() => {
                        setBagItems((current) => current.filter((item) => item.productId !== product.id));
                      }}
                    />
                  ))}
                  {group.locked.length ? <div className="grp">{SPORT_NAMES[group.sport]} · Unlocks in Stage 2</div> : null}
                  {group.locked.map((product) => (
                    <ProductCard key={product.id} product={product} region={region} selected={false} selection={{}} onSelection={() => undefined} onSelect={() => undefined} onClear={() => undefined} />
                  ))}
                </div>
              ))}
            </div>
            <div className="pack-foot">
              <div className="sel">{bagItems.length > 0 ? <>Stage 1 Creator Bag: <strong>{bagLabel(bagItems)}</strong> &nbsp;·&nbsp; attached to your application</> : <>Add eligible Stage 1 items with <strong>Add to Pack</strong></>}</div>
              <a className="btn" href="#apply">Continue to application</a>
            </div>
            <p className="pack-note">Stage 1 Creator Bag: any mix of eligible items totalling US$250 RRP or under. Golf gloves 2-packs count as 1 item. Big gift bundles stay out of Stage 1.</p>
          </div>
        </section>

        <section id="asks">
          <div className="wrap asks">
            <figure>
              <img src="/assets/mvp-life-golf-carry-cream-bag-course.jpg" alt="MVP golfer in a beret carrying a cream MVP stand bag with knit tassel headcovers across the course, hills and blue sky behind" />
            </figure>
            <div>
              <p className="eyebrow">What we ask</p>
              <h2>Clear from<br />the start.</h2>
              <dl>
                <div><dt>Your pack is earned in stages</dt><dd>Your Stage 1 Creator Bag comes first: any mix of eligible items totalling US$250 RRP or under. Once your Stage 1 content and agreement are complete, your larger-value Stage 2 gift unlocks, including Golf Bags and Heavy Punching Bags.</dd></div>
                <div><dt>A clear content window</dt><dd>Stage 1: 5 unique stills of the product in use + 1 unboxing &amp; reaction or product-in-use video (min. 30 seconds), within 45 days of receiving your gear. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays. No public social post required (posting with your 10% follower code is optional to earn 15% commission). Stage 2: 5 unique images + 1 tagged social post + 1 video (min. 30 seconds) within 45 days.</dd></div>
                <div><dt>Uploading takes minutes</dt><dd>Drop your stills and video files into your Creator Hub, from your phone or desktop.</dd></div>
                <div><dt>How we use your content</dt><dd>Indefinite for organic and website use; 12 months for paid advertising. Please mark gifted posts as #ad or #gifted. A one-off US$200 bonus applies only when a piece of content scales past US$1,000 in paid ad spend.</dd></div>
              </dl>
            </div>
          </div>
        </section>

        <section className="faq" id="faq">
          <div className="wrap">
            <div className="sec-head">
              <p className="eyebrow">Good to know</p>
              <h2>Questions, answered.</h2>
            </div>
            <details open><summary>Is the program invite-only?</summary><p>Yes. Places are by invitation, and there is nothing to pay to join. If you think you would be a good fit, you can still introduce yourself through our application. Stage 1 is currently open to creators in the United States, Australia, and Canada.</p></details>
            <details><summary>How does my pack unlock?</summary><p>You begin with a Stage 1 Creator Bag of any mix of eligible items totalling US$250 RRP or under. Once your Stage 1 content and agreement are complete, your larger-value Stage 2 gift unlocks, including Golf Bags and Heavy Punching Bags, chosen from live, in-stock MVP pieces. Creators with a strong aesthetic and/or who go over and above may be invited by MVP into our Paid Ambassador Program (3–6 months).</p></details>
            <details><summary>How do I upload my content?</summary><p>Through your Creator Hub. You can send high-res stills and video files straight from your phone after you are approved. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays.</p></details>
            <details><summary>What content do I need to create?</summary><p>Stage 1: 5 unique stills of the product in use + 1 unboxing &amp; reaction video or 1 product-in-use video (min. 30 seconds), uploaded within 45 days of receiving your gear. Videos can be raw or pre-edited. No copyrighted music, and please keep any on-screen text minimal. Photos should be free of text overlays. No public social post required (posting with your 10% follower code is optional to earn 15% commission). Stage 2: 5 unique images + 1 tagged social post + 1 video (min. 30 seconds) within 45 days of receiving your gear.</p></details>
            <details><summary>How and when do I get paid?</summary><p>Your code, sales and 15% commission are tracked in the Creator Hub. Commissions stay pending for 30 days, then become eligible for the monthly payout to your saved PayPal or Wise email. Separately, a one-off US$200 cash bonus is paid when a piece of your content scales past US$1,000 in MVP paid ad spend. That bonus does not apply to organic social or website use, or to initial ad testing.</p></details>
            <details><summary>What is MVP Creators Club?</summary><p>Approved creators receive early access to new drops and limited small-batch releases before the public, eligibility for Quarterly Creator Spotlights on MVP&apos;s Instagram and Journal, and priority fast-track consideration for Stage 2 and Stage 3.</p></details>
            <details><summary>Can MVP use my content?</summary><p>Yes. Your agreement gives MVP a licence to the content you supply: indefinite for organic and website use; 12 months for paid advertising. There is no exclusivity and there are no product protection clauses.</p></details>
          </div>
        </section>

        <section className="apply" id="apply">
          <div className="wrap apply-grid">
            <div className="apply-side">
              <p className="eyebrow">Your application</p>
              <h2>Apply to<br />join the team.</h2>
              <p className="lede">Tell us a little about you and confirm your Stage 1 Creator Bag. Our team reviews every application personally and replies by email. Stage 1 is currently open to US, AU, and CA creators.</p>
              <figure>
                <img src="/assets/mvp-life-golf-glove-pocket.jpg" alt="White MVP cabretta leather golf glove with the brass crest marker, tucked into a trouser pocket on the course" />
              </figure>
              <p className="fine">Invite only &nbsp;·&nbsp; Nothing to pay to join</p>
            </div>
            <form className={`form${sent ? " sent" : ""}`} onSubmit={onSubmit}>
              <div className="fgrid">
                <div className="field"><label htmlFor="fName">Full Name</label><input type="text" id="fName" name="name" autoComplete="name" required /></div>
                <div className="field"><label htmlFor="fEmail">Email Address</label><input type="email" id="fEmail" name="email" autoComplete="email" required /></div>
                <div className="field full">
                  <label htmlFor="fAddr">Shipping Address &amp; Country</label>
                  <div className="addr">
                    <input type="text" id="fAddr" name="address" autoComplete="street-address" placeholder="Street address, city, postcode" required />
                    <select id="fCountry" name="country" value={region} onChange={(e) => chooseRegion(e.target.value as Region)} aria-label="Shipping country">
                      <option value="US">United States (USA)</option>
                      <option value="AU">Australia (AU)</option>
                      <option value="CA">Canada (CA)</option>
                    </select>
                  </div>
                  <p className="sync">Stage 1 currently accepts applications from the United States, Australia, and Canada only.</p>
                </div>
                <div className="field full">
                  <span className="flabel">Preferred Sport(s)</span>
                  <div className="fpills">
                    {SPORTS.map((sport) => (
                      <button key={sport} type="button" className="pill" aria-pressed={sports.includes(sport)} onClick={() => toggleSport(sport)}>
                        <span className="tick" aria-hidden="true">✓</span>{SPORT_NAMES[sport]}
                      </button>
                    ))}
                  </div>
                  <p className="sync">Synced with your sport selection in the pack builder above.</p>
                </div>
                <div className="field full">
                  <span className="flabel">Social Handles</span>
                  <div className="socials">
                    <label className="soc"><span>Instagram</span><input type="text" name="instagram" aria-label="Instagram handle" /></label>
                    <label className="soc"><span>TikTok</span><input type="text" name="tiktok" aria-label="TikTok handle" /></label>
                    <label className="soc"><span>YouTube</span><input type="text" name="youtube" aria-label="YouTube handle" /></label>
                  </div>
                </div>
                <div className="field full">
                  <label htmlFor="fLinks">Best Content Links <span className="opt">&nbsp;·&nbsp; 2–3 recent posts or reels</span></label>
                  <textarea id="fLinks" name="links" placeholder="Paste 2–3 links, one per line" />
                </div>
                <div className="field full">
                  <label htmlFor="fNotes">Notes</label>
                  <textarea id="fNotes" name="notes" placeholder="Anything else the MVP team should know" />
                </div>
                <div className="attached">
                  <div className="thumb">{selected ? <img src={selected.image} alt="" /> : null}</div>
                  <div>
                    <span className="k">Your Stage 1 Creator Bag</span>
                    <span className="t">{bagItems.length > 0 ? bagLabel(bagItems) : "No Stage 1 Creator Bag items selected yet"}</span>
                    <span className="s">{bagItems.some((item) => {
                      const product = products.find((entry) => entry.id === item.productId);
                      return product && needsVariantChoice(product) && !item.variantId;
                    }) ? "Choose the hand, size, or weight on each selected pack item above." : "Attached to your application for review."}</span>
                  </div>
                  <a className="chg" href="#pack">Change item</a>
                </div>
              </div>
              <div className="form-actions">
                <label className="terms-check">
                  <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} required />
                  <span>
                    I have read and agree to the{" "}
                    <button type="button" className="terms-link" onClick={() => setTermsOpen(true)}>
                      <strong>MVP Creators Club Terms &amp; Conditions</strong>
                    </button>
                  </span>
                </label>
                <button className="btn" type="submit" disabled={busy || sent || !termsAccepted}>{busy ? "Sending…" : "Submit Application"}</button>
                <p className="review">Every application is reviewed by the MVP team. Nothing ships until your application is approved and your creator agreement is signed.</p>
                {error ? <p className="review" role="alert">{error}</p> : null}
                <p className="ok" role="status">Thank you. Your application has been received and will be reviewed by the MVP team.</p>
              </div>
            </form>
          </div>
        </section>
      </main>
      <footer>Modest Vintage Player &nbsp;·&nbsp; MVP Creators Club</footer>
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </>
  );
}

function ProductCard({
  product,
  region,
  selected,
  blockedReason,
  selection,
  onSelection,
  onSelect,
  onClear,
}: {
  product: CatalogProduct;
  region: Region;
  selected: boolean;
  blockedReason?: string | null;
  selection: Record<string, string>;
  onSelection: (next: Record<string, string>) => void;
  onSelect: (variant: null) => void;
  onClear: () => void;
}) {
  const off = !product.stage2 && region !== "US" && product.usOnly;
  const [hint, setHint] = useState("");

  function add() {
    if (blockedReason) {
      setHint(blockedReason);
      return;
    }
    if (needsVariantChoice(product)) {
      const variant = matchVariant(product, selection);
      if (!variant) {
        setHint("Choose the options for this piece before adding it.");
        return;
      }
      if (!variant.available) {
        setHint("That combination is currently unavailable.");
        return;
      }
      setHint("");
      onSelect(null);
      return;
    }
    setHint("");
    onSelect(null);
  }

  return (
    <article className={`card${product.stage2 ? " locked" : ""}${selected ? " is-sel" : ""}${off ? " region-off" : ""}${blockedReason && !selected ? " is-blocked" : ""}`}>
      <span className="ph">
        <img src={product.image} alt={product.title} />
        {product.stage2 ? <span className="tag">Stage 2</span> : selected ? <span className="tag">Stage 1 pick</span> : null}
      </span>
      <span className="nm">{product.title}</span>
      {typeof product.rrpUsd === "number" ? <span className="price">${product.rrpUsd} USD RRP</span> : null}
      {!product.stage2 && !off ? (
        <VariantFields
          product={product}
          selection={selection}
          idPrefix={product.id}
          onChange={(next) => {
            setHint("");
            onSelection(next);
          }}
        />
      ) : null}
      {product.stage2 ? (
        <span className="later">Available once Stage 1 content &amp; agreement are complete.</span>
      ) : off ? (
        <>
          <button type="button" className="add" disabled>Add to Pack</button>
          <span className="later us-only">Available for US shipping only</span>
        </>
      ) : (
        <>
          <button type="button" className="add" aria-pressed={selected} disabled={Boolean(blockedReason)} onClick={add}>
            {selected ? (blockedReason || "Add another") : blockedReason || "Add to Pack"}
          </button>
          {selected ? <button type="button" className="add" onClick={onClear}>Remove from Bag</button> : null}
          {hint ? <span className="variant-hint">{hint}</span> : null}
        </>
      )}
    </article>
  );
}
