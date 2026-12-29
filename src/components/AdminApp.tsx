"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { SPORT_NAMES, sportLabelList } from "@/lib/catalog";
import { giftAwaitingAdmin, giftCanFulfil, giftStatusLabel, shopifyAdminOrderUrl } from "@/lib/gifts";
import { bagItemQuantity, formatUsd, parseStage1Bag } from "@/lib/creator-bag";
import { socialLinks } from "@/lib/socials";
import { GiftTracking, giftTrackingVisible, parseFulfillments } from "./GiftTracking";

type Creator = {
  id: string;
  full_name: string;
  email: string;
  handle: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  sports: string[];
  stage: string;
  location_label: string | null;
  country: string;
  stage1_product_id: string | null;
  stage1_product_title: string | null;
  stage1_product_image: string | null;
  stage1_variant_title: string | null;
  terms_accepted_at: string | null;
  collabs_invited_at: string | null;
  collabs_code: string | null;
  discount_code: string | null;
  discount_status: string | null;
  referral_link: string | null;
  payout_method: string | null;
  payout_email: string | null;
  next_steps_open: boolean | null;
  notes: string | null;
  content_links: string | null;
  address_line: string | null;
  approved_at: string | null;
};
type Order = { id: string; creator_id: string; stage: string; product_title: string; product_image: string | null; shopify_order_ref: string | null; shopify_order_id: string | null; status: string; tracking_number: string | null; tracking_url?: string | null; fulfillments_json?: unknown; created_at: string; variant_title: string | null; bag_json: string | null; shipping_address: string | null };
type Upload = { id: string; creator_id: string; kind: string; title: string; mime_type: string; status: string; created_at: string; scaled_paid_ad?: boolean; bonus_earned_at?: string | null };
type Contract = { id: string; creator_id: string; kind: string; title: string; reference: string; status: string; signed_at: string | null; created_at: string };
type Email = { id: string; template: string; recipient: string; subject: string; status: string; provider: string; created_at: string; body_html: string };
type PayoutRow = { creatorId: string; name: string; email: string; discountCode: string | null; payoutMethod: string | null; payoutEmail: string | null; pendingCents: number; approvedCents: number; paidCents: number };

const STAGE_LABEL: Record<string, string> = { pending: "Pending Approval", s1: "Stage 1", s2: "Stage 2", paid: "Paid Ambassador 3–6 mo", declined: "Declined" };
const EMAIL_LABEL: Record<string, string> = {
  application_received: "Application received",
  application_approved: "Acceptance",
  agreement_signed: "Agreement signed",
  application_declined: "Application declined",
  kit_dispatched: "Kit dispatched",
  kit_delivered: "Kit delivered",
  stage2_invite: "Stage 2 invite",
  stage3_invite: "Stage 3 invite",
  magic_link: "Creator sign-in link",
  admin_magic_link: "Admin sign-in link",
  admin_application_ping: "New application alert",
  gift_order_pending: "Gift order pending",
  gift_order_placed: "Gift order placed",
  content_uploaded: "Content uploaded alert",
  content_received: "Content received",
  content_approved: "Content approved",
  content_changes: "Content changes requested",
  cash_bonus: "Cash bonus earned",
  payout_sent: "Payout sent",
};

function emailLabel(template: string): string {
  return EMAIL_LABEL[template] || template;
}

function promptTracking(current?: string | null): string | null {
  const value = window.prompt("Optional tracking number", current && current !== "TRACKING-PENDING" ? current : "");
  if (value === null) return null;
  return value.trim();
}
const ADMIN_TABS = new Set(["roster", "gifts", "content", "contracts", "emails", "payouts"]);
const ADMIN_RETURN_KEY = "mvp_admin_return";

function validatedAdminReturn(search: string): { review: string | null; tab: string | null } {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const reviewRaw = params.get("review") || "";
  const tabRaw = params.get("tab") || "";
  return {
    review: /^cr_[a-z0-9]+$/i.test(reviewRaw) ? reviewRaw : null,
    tab: ADMIN_TABS.has(tabRaw) ? tabRaw : null,
  };
}

function rememberAdminReturn(search: string) {
  const next = validatedAdminReturn(search);
  if (!next.review && !next.tab) return;
  try {
    localStorage.setItem(ADMIN_RETURN_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures; the current page query is still used.
  }
}

function readRememberedAdminReturn(): { review: string | null; tab: string | null } {
  try {
    const raw = localStorage.getItem(ADMIN_RETURN_KEY);
    if (!raw) return { review: null, tab: null };
    const parsed = JSON.parse(raw) as { review?: unknown; tab?: unknown };
    return validatedAdminReturn(
      new URLSearchParams({
        ...(typeof parsed.review === "string" ? { review: parsed.review } : {}),
        ...(typeof parsed.tab === "string" ? { tab: parsed.tab } : {}),
      }).toString(),
    );
  } catch {
    return { review: null, tab: null };
  }
}

function adminReturnPath(next: { review: string | null; tab: string | null }): string {
  const params = new URLSearchParams();
  if (next.review) params.set("review", next.review);
  if (next.tab) params.set("tab", next.tab);
  const query = params.toString();
  return query ? `/admin?${query}` : "/admin";
}

function clearAdminReturn() {
  try {
    localStorage.removeItem(ADMIN_RETURN_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function AdminApp() {
  const [ready, setReady] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [expiredLink, setExpiredLink] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const [tab, setTab] = useState("roster");
  const [sport, setSport] = useState("all");
  const [stage, setStage] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [emails, setEmails] = useState<Email[]>([]);
  const [toast, setToast] = useState("");
  const [emailView, setEmailView] = useState<Email | null>(null);
  const [paidTerms, setPaidTerms] = useState("3–6 month paid contracts for content creation, reviewed with the creator.");
  const [paidMonths, setPaidMonths] = useState(3);
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedDraft, setEmbedDraft] = useState("");
  const [followUpId, setFollowUpId] = useState<string | null>(null);
  const [codeDraft, setCodeDraft] = useState<Record<string, string>>({});
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [payAmount, setPayAmount] = useState<Record<string, string>>({});
  const [payNote, setPayNote] = useState<Record<string, string>>({});
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importDraft, setImportDraft] = useState({
    name: "",
    email: "",
    country: "US",
    sports: "golf",
    instagram: "",
    tiktok: "",
    youtube: "",
    links: "",
    notes: "",
  });

  async function loadState() {
    const response = await fetch("/api/admin/state");
    if (!response.ok) return;
    const data = await response.json();
    setCreators(data.creators || []);
    setOrders(data.orders || []);
    setUploads(data.uploads || []);
    setContracts(data.contracts || []);
    setEmails(data.emails || []);
    setPayouts(data.payouts || []);
    setEmbedUrl(data.instagramEmbedUrl || "");
    setEmbedDraft(data.instagramEmbedUrl || "");
  }

  useEffect(() => {
    const current = validatedAdminReturn(window.location.search);
    setExpiredLink(new URLSearchParams(window.location.search).get("expired") === "1");
    (async () => {
      const response = await fetch("/api/admin/session");
      const data = await response.json();
      const signedIn = Boolean(data.admin);
      if (!signedIn) {
        if (current.review || current.tab) rememberAdminReturn(window.location.search);
      } else {
        const remembered = current.review || current.tab ? current : readRememberedAdminReturn();
        if (remembered.review) setSelected(remembered.review);
        if (remembered.tab) setTab(remembered.tab);
        if ((remembered.review || remembered.tab) && !current.review && !current.tab) {
          window.history.replaceState(null, "", adminReturnPath(remembered));
        }
        clearAdminReturn();
      }
      setAdmin(signedIn);
      setReady(true);
      if (signedIn) await loadState();
    })();
  }, []);

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = String(new FormData(event.currentTarget).get("email") || email).trim();
    if (!submitted.includes("@")) {
      setInvalid(true);
      return;
    }
    setEmail(submitted);
    setInvalid(false);
    setFormError("");
    setSending(true);
    rememberAdminReturn(window.location.search);
    try {
      const response = await fetch("/api/hub/magic", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: submitted }),
      });
      const data = await response.json().catch(() => ({} as { message?: string; error?: string }));
      if (!response.ok) {
        setFormError(data.error || "Could not send the sign-in link.");
        return;
      }
      setSent(true);
      setMessage(data.message || "If this email is approved, a private sign-in link is on its way.");
    } catch {
      setFormError("Could not send the sign-in link.");
    } finally {
      setSending(false);
    }
  }

  async function previewCreator(id: string) {
    const response = await fetch("/api/admin/preview-creator", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ creatorId: id }),
    });
    const data = await response.json();
    if (!response.ok) {
      setToast(data.error || "Preview could not be opened.");
      return;
    }
    window.location.href = data.hub || "/hub";
  }

  async function act(action: string, id: string, extra?: Record<string, unknown>) {
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, id, ...extra }),
    });
    const data = await response.json();
    setToast(response.ok ? (data.message || (action === "approve" ? "Accepted." : action === "sync_orders" ? "Shopify orders synced." : action === "mark_paid" ? "Payout marked paid." : "Saved.")) : data.error || "Action failed.");
    if (response.ok && action === "approve") {
      setFollowUpId(id);
      setSelected(id);
    }
    await loadState();
    return response.ok;
  }

  const filtered = useMemo(() => creators.filter((c) => {
    const okSport = sport === "all" || (c.sports || []).includes(sport);
    const okStage = stage === "all" || c.stage === stage;
    return okSport && okStage;
  }), [creators, sport, stage]);

  const current = creators.find((c) => c.id === selected) || null;
  const pendingApplications = creators.filter((c) => c.stage === "pending");
  const pendingGifts = orders.filter((o) => giftAwaitingAdmin(o.status));
  const pendingCount = pendingApplications.length + pendingGifts.length;
  function onboardingStatus(creator: Creator): string {
    if (creator.stage === "pending" || creator.stage === "declined") return "";
    const signed = contracts.some((contract) => contract.creator_id === creator.id && contract.kind === "stage1" && contract.status === "signed");
    if (!signed) return "Awaiting agreement";
    const ordered = orders.some((order) => order.creator_id === creator.id && order.stage === "s1" && order.status !== "declined" && order.status !== "cancelled");
    return ordered ? "Kit ordered" : "Agreement signed, choosing kit";
  }

  async function acceptCreator(creator: Creator) {
    if (approvingId) return;
    if (!window.confirm(`Accept ${creator.full_name}? This sends their acceptance email.`)) return;
    setApprovingId(creator.id);
    await act("approve", creator.id);
    setApprovingId(null);
  }

  const nextStepCreators = creators.filter((c) => {
    if (c.stage === "pending" || c.stage === "declined") return false;
    return c.id === followUpId || Boolean(c.next_steps_open);
  });

  if (!ready) return <p style={{ padding: 40 }}>Loading admin…</p>;

  if (!admin) {
    return (
      <>
        <header className="site-head site-head-login">
          <div className="wrap">
            <a className="site-logo" href="/" aria-label="Modest Vintage Player">
              <img src="/assets/mvp-wordmark-green.png" alt="Modest Vintage Player" />
            </a>
          </div>
        </header>
        <main className="admin-login">
          <div className="login-card">
            <p className="eyebrow">MVP Admin</p>
            <h1>Admin<br /><em>sign-in</em></h1>
            {expiredLink && !sent ? <p className="login-expired" role="status">That link has expired, request a new one.</p> : null}
            {!sent ? (
              <>
                <p className="helper">Enter your admin email address to receive a private sign-in link.</p>
                <form className={invalid ? "invalid" : ""} onSubmit={sendLink} noValidate>
                  <label htmlFor="admin-email">Email address</label>
                  <input
                    type="email"
                    id="admin-email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                  <p className="err">Please enter your email address.</p>
                  {formError ? <p className="form-error" role="alert">{formError}</p> : null}
                  <button type="submit" className="btn" disabled={sending}>{sending ? "Sending…" : "Send sign-in link"}</button>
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
            <p className="login-foot-note">Private access for MVP admin</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <header className="site-head">
        <div className="wrap">
          <div className="brand">
            <a href="/"><img src="/assets/mvp-wordmark-green.png" alt="Modest Vintage Player" /></a>
            <span className="lbl">Admin · MVP Creators Club</span>
          </div>
          <nav className="head-links">
            <a className="preview-entry" href="/hub?preview=email">Preview creator view</a>
            <a className="plain" href="/">Welcome Page</a>
            <a className="plain" href="/hub">Creator Hub</a>
          </nav>
        </div>
      </header>
      <div className="tabsbar">
        <div className="wrap">
          <nav className="tabs" role="tablist">
            {[
              ["roster", "Roster"],
              ["gifts", "Gifts Received"],
              ["content", "Content Library"],
              ["contracts", "Contracts Hub"],
              ["payouts", "Payouts"],
              ["emails", "Email Log"],
            ].map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
            ))}
          </nav>
        </div>
      </div>
      {tab === "roster" ? (
      <section className="pending-queue wrap" aria-labelledby="pendingQueueTitle">
        <div className="pending-head">
          <div>
            <p className="eyebrow">Triage</p>
            <h1 id="pendingQueueTitle">Pending <em>Requests</em></h1>
            <p>Approve or decline applications, then confirm the 10% follower code and gift-order next steps without leaving this queue.</p>
            <button type="button" className="mini" onClick={() => setImportOpen((open) => !open)}>{importOpen ? "Close add applicant" : "Add applicant"}</button>
          </div>
          <span className="pending-count" aria-label={`${pendingCount} pending requests`}>{pendingCount}</span>
        </div>
        {importOpen ? (
          <form
            className="import-applicant"
            onSubmit={async (event) => {
              event.preventDefault();
              const ok = await act("import_applicant", "", {
                name: importDraft.name,
                email: importDraft.email,
                country: importDraft.country,
                sports: importDraft.sports.split(",").map((value) => value.trim()).filter(Boolean),
                instagram: importDraft.instagram,
                tiktok: importDraft.tiktok,
                youtube: importDraft.youtube,
                links: importDraft.links,
                notes: importDraft.notes,
                termsAccepted: true,
              });
              if (ok) {
                setImportOpen(false);
                setImportDraft({ name: "", email: "", country: "US", sports: "golf", instagram: "", tiktok: "", youtube: "", links: "", notes: "" });
              }
            }}
          >
            <p className="pending-k">Import a pending applicant. No emails are sent.</p>
            <input required placeholder="Name" value={importDraft.name} onChange={(e) => setImportDraft({ ...importDraft, name: e.target.value })} />
            <input required type="email" placeholder="Email" value={importDraft.email} onChange={(e) => setImportDraft({ ...importDraft, email: e.target.value })} />
            <select value={importDraft.country} onChange={(e) => setImportDraft({ ...importDraft, country: e.target.value })}>
              <option value="US">United States</option>
              <option value="AU">Australia</option>
              <option value="CA">Canada</option>
            </select>
            <input placeholder="Sports, comma separated: golf, boxing, racquet, lifestyle" value={importDraft.sports} onChange={(e) => setImportDraft({ ...importDraft, sports: e.target.value })} />
            <input placeholder="Instagram" value={importDraft.instagram} onChange={(e) => setImportDraft({ ...importDraft, instagram: e.target.value })} />
            <input placeholder="TikTok" value={importDraft.tiktok} onChange={(e) => setImportDraft({ ...importDraft, tiktok: e.target.value })} />
            <input placeholder="YouTube" value={importDraft.youtube} onChange={(e) => setImportDraft({ ...importDraft, youtube: e.target.value })} />
            <input placeholder="Portfolio links" value={importDraft.links} onChange={(e) => setImportDraft({ ...importDraft, links: e.target.value })} />
            <textarea placeholder="Notes" value={importDraft.notes} onChange={(e) => setImportDraft({ ...importDraft, notes: e.target.value })} />
            <button type="submit" className="mini solid">Save pending applicant</button>
          </form>
        ) : null}
        {pendingCount === 0 ? <p className="pending-empty">No pending applications or gift orders.</p> : null}
        <div className="pending-list">
          {pendingApplications.map((c) => (
            <article className="pending-card" key={c.id}>
              <div className="pending-pack">
                {c.stage1_product_image ? <img src={c.stage1_product_image} alt="" /> : null}
              </div>
              <div className="pending-body">
                <p className="pending-k">Pending application</p>
                <h2>{c.full_name}</h2>
                <p className="pending-meta">{c.email} · {c.country} · {sportLabelList(c.sports || [])}</p>
                <p className="pending-meta">{c.stage1_product_title || "Choose your Creator Pack in the Creator Hub"}{c.stage1_variant_title && !(c.stage1_product_title || "").includes(" + ") ? ` · ${c.stage1_variant_title}` : ""}</p>
                {c.notes ? <p className="pending-meta">{c.notes}</p> : null}
                {c.content_links ? <p className="pending-meta">{c.content_links}</p> : null}
                <p className="pending-meta">{c.terms_accepted_at ? `Terms accepted ${new Date(c.terms_accepted_at).toLocaleString()}` : "Terms timestamp not recorded"}</p>
                <SocialLinks creator={c} />
              </div>
              <div className="pending-acts">
                <button type="button" className="mini solid" disabled={approvingId === c.id} onClick={() => acceptCreator(c)}>Approve</button>
                <button type="button" className="mini" onClick={() => act("decline", c.id)}>Decline</button>
              </div>
            </article>
          ))}
          {pendingGifts.map((o) => {
            const creator = creators.find((c) => c.id === o.creator_id);
            return (
              <article className="pending-card gift" key={o.id}>
                <div className="pending-pack">
                  {o.product_image ? <img src={o.product_image} alt="" /> : null}
                </div>
                <div className="pending-body">
                  <p className="pending-k">Pending gift order approval</p>
                  <h2>{creator?.full_name || "Creator"}</h2>
                  <p className="pending-meta">{creator?.email} · {creator?.country} · {o.stage === "s2" ? "Stage 2" : "Stage 1"}</p>
                  <p className="pending-meta">{o.product_title}{o.variant_title ? ` · ${o.variant_title}` : ""} · {giftStatusLabel(o.status)}</p>
                  {creator ? <SocialLinks creator={creator} /> : null}
                </div>
                <div className="pending-acts">
                  <button type="button" className="mini solid" onClick={() => act("approve_gift", o.id)}>Approve &amp; Create Shopify Gift Order</button>
                  {o.status !== "held" ? <button type="button" className="mini" onClick={() => act("hold_gift", o.id)}>Hold</button> : null}
                  <button type="button" className="mini" onClick={() => act("decline_gift", o.id)}>Decline</button>
                </div>
              </article>
            );
          })}
        </div>
        {nextStepCreators.length > 0 ? (
          <div className="next-steps">
            <p className="eyebrow">Next Steps</p>
            {nextStepCreators.map((c) => {
              const pendingGift = orders.find((o) => o.creator_id === c.id && giftAwaitingAdmin(o.status));
              const hasContent = uploads.some((u) => u.creator_id === c.id);
              const code = codeDraft[c.id] ?? c.discount_code ?? "";
              return (
                <article className={`next-card${c.id === followUpId ? " fresh" : ""}`} key={c.id}>
                  <h2>{c.full_name}</h2>
                  <ol>
                    <li className="done">Approval &amp; Creator Hub email sent ✓</li>
                    <li>
                      10% follower code {c.discount_status === "pending" ? "· Shopify create pending" : c.discount_status === "mock" ? "· saved locally until Shopify is connected" : "· live"}
                      <div className="collabs-row">
                        <input value={code} onChange={(e) => setCodeDraft((prev) => ({ ...prev, [c.id]: e.target.value.toUpperCase() }))} placeholder="FIRSTNAME10" aria-label={`Discount code for ${c.full_name}`} />
                        <button type="button" className="mini solid" onClick={() => act("update_discount_code", c.id, { code })}>Save code</button>
                        {c.referral_link ? <a className="mini" href={c.referral_link} target="_blank" rel="noopener noreferrer">Referral link</a> : null}
                      </div>
                    </li>
                    <li>
                      {hasContent ? "Next stage actions ready" : "Next stage actions unlock once they submit content"}
                      <div className="acts">
                        {pendingGift ? <button type="button" className="mini solid" onClick={() => act("approve_gift", pendingGift.id)}>Approve &amp; Create Shopify Gift Order</button> : null}
                        <button type="button" className="mini" disabled={c.stage !== "s1" || !hasContent} onClick={() => { if (window.confirm("Send the Stage 2 invite email to this creator?")) void act("stage2", c.id); }}>Invite to Stage 2</button>
                        <button type="button" className="mini" disabled={c.stage === "paid" || !hasContent} onClick={() => { if (window.confirm("Send the Paid Ambassador invite email to this creator?")) void act("paid", c.id, { months: paidMonths, terms: paidTerms }); }}>Invite to Stage 3 Paid 3–6 mo</button>
                      </div>
                    </li>
                  </ol>
                </article>
              );
            })}
          </div>
        ) : null}
      </section>
      ) : null}
      {tab === "roster" ? (
      <div className="embed-settings wrap">
        <div>
          <p className="eyebrow">Creator Hub lookbook</p>
          <p>Optional Instagram embed. Leave blank to show only the curated MVP lookbook. Use an https URL from behold.so, snapwidget.com, or instagram.com.</p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            act("set_instagram_embed", "hub", { url: embedDraft });
          }}
        >
          <input value={embedDraft} onChange={(event) => setEmbedDraft(event.target.value)} placeholder="https://w.behold.so/…" aria-label="Instagram embed URL" />
          <button type="submit" className="mini solid">Save embed</button>
          {embedUrl ? <button type="button" className="mini" onClick={() => { setEmbedDraft(""); act("set_instagram_embed", "hub", { url: "" }); }}>Clear</button> : null}
        </form>
      </div>
      ) : null}
      <main className="wrap">
        {tab === "roster" ? (
          <section>
            <div className="intro">
              <div>
                <p className="eyebrow">All Creators &amp; Pending Applications</p>
                <h1>Creator <em>Roster</em></h1>
                <p>Review applications, track gifts and content, and mark Scaled Paid Ad ($200 Bonus Earned) once a piece scales past US$1,000 in paid ad spend.</p>
              </div>
            </div>
            <div className="stats">
              <div className="stat"><b>{creators.filter((c) => c.stage !== "pending" && c.stage !== "declined").length}</b><span>Active Creators</span></div>
              <div className="stat"><b>{creators.filter((c) => c.stage === "pending").length}</b><span>Pending Applications</span></div>
              <div className="stat"><b>{creators.filter((c) => c.stage === "s1").length}</b><span>Stage 1</span></div>
              <div className="stat"><b>{creators.filter((c) => c.stage === "s2").length}</b><span>Stage 2 Unlocked</span></div>
              <div className="stat"><b>{creators.filter((c) => c.stage === "paid").length}</b><span>Paid Ambassador (3–6 mo)</span></div>
            </div>
            <div className="filters">
              <div className="fgroup"><span className="fl">Sport</span>
                {[["all", "All Sports"], ["golf", "Golf"], ["boxing", "Boxing & MMA"], ["racquet", "Racquet Sports"], ["lifestyle", "Lifestyle"]].map(([id, label]) => (
                  <button key={id} type="button" className="pill" aria-pressed={sport === id} onClick={() => setSport(id)}>{label}</button>
                ))}
              </div>
              <div className="fgroup"><span className="fl">Stage</span>
                {[["all", "All Stages"], ["pending", "Pending Approval"], ["s1", "Stage 1"], ["s2", "Stage 2"], ["paid", "Paid Ambassador 3–6 mo"]].map(([id, label]) => (
                  <button key={id} type="button" className="pill" aria-pressed={stage === id} onClick={() => setStage(id)}>{label}</button>
                ))}
              </div>
            </div>
            <div className={`roster-layout${current ? " with-drawer" : ""}`}>
              <div className="panel">
                <table className="desk">
                  <thead><tr><th>Creator</th><th>Sport(s)</th><th>Stage</th><th>Gifts</th><th>Content</th><th>Contract</th><th className="r">Actions</th></tr></thead>
                  <tbody>
                    {filtered.map((c) => (
                      <tr key={c.id} className={selected === c.id ? "sel" : ""} onClick={() => setSelected(c.id)}>
                        <td className="who"><span className="nm">{c.full_name}</span><span className="hd">{c.email}</span><SocialLinks creator={c} /></td>
                        <td className="sp">{sportLabelList(c.sports || [])}</td>
                        <td><span className={`badge ${c.stage === "pending" ? "pending" : c.stage === "s2" ? "s2" : c.stage === "paid" ? "paid" : ""}`}>{STAGE_LABEL[c.stage] || c.stage}</span>{onboardingStatus(c) ? <span className="hd">{onboardingStatus(c)}</span> : null}</td>
                        <td>{orders.filter((o) => o.creator_id === c.id).length}</td>
                        <td>{uploads.filter((u) => u.creator_id === c.id && u.scaled_paid_ad).length ? `${uploads.filter((u) => u.creator_id === c.id && u.scaled_paid_ad).length} bonus earned` : uploads.filter((u) => u.creator_id === c.id && u.status !== "approved").length ? `${uploads.filter((u) => u.creator_id === c.id && u.status !== "approved").length} to review` : uploads.filter((u) => u.creator_id === c.id).length ? "Approved" : "—"}</td>
                        <td>{contracts.filter((k) => k.creator_id === c.id).slice(-1)[0]?.status || "Not issued"}</td>
                        <td className="r">
                          {c.stage === "pending" ? (
                            <div className="acts">
                              <button type="button" className="mini solid" disabled={approvingId === c.id} onClick={(e) => { e.stopPropagation(); acceptCreator(c); }}>Approve</button>
                              <button type="button" className="mini" onClick={(e) => { e.stopPropagation(); act("decline", c.id); }}>Decline</button>
                            </div>
                          ) : (
                            <button type="button" className="mini" onClick={(e) => { e.stopPropagation(); setSelected(c.id); }}>Manage</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mcards">
                  {filtered.map((c) => (
                    <article key={c.id} className={`mcard${selected === c.id ? " sel" : ""}`} onClick={() => setSelected(c.id)}>
                      <div className="top">
                        <div className="who"><span className="nm">{c.full_name}</span><span className="hd">{c.email}</span><SocialLinks creator={c} /></div>
                        <span className={`badge ${c.stage === "pending" ? "pending" : c.stage === "s2" ? "s2" : c.stage === "paid" ? "paid" : ""}`}>{STAGE_LABEL[c.stage] || c.stage}</span>
                      </div>
                      <div className="meta">
                        <span>{sportLabelList(c.sports || [])}</span>
                        <span>{orders.filter((o) => o.creator_id === c.id).length} gifts</span>
                        <span>{uploads.filter((u) => u.creator_id === c.id && u.scaled_paid_ad).length ? `${uploads.filter((u) => u.creator_id === c.id && u.scaled_paid_ad).length} bonus earned` : uploads.filter((u) => u.creator_id === c.id && u.status !== "approved").length ? `${uploads.filter((u) => u.creator_id === c.id && u.status !== "approved").length} to review` : uploads.filter((u) => u.creator_id === c.id).length ? "Content approved" : "No content yet"}</span>
                        <span>{contracts.filter((k) => k.creator_id === c.id).slice(-1)[0]?.status || "Not issued"}</span>
                      </div>
                      <div className="acts">
                        {c.stage === "pending" ? (
                          <>
                            <button type="button" className="mini solid" disabled={approvingId === c.id} onClick={(e) => { e.stopPropagation(); acceptCreator(c); }}>Approve</button>
                            <button type="button" className="mini" onClick={(e) => { e.stopPropagation(); act("decline", c.id); }}>Decline</button>
                          </>
                        ) : (
                          <button type="button" className="mini" onClick={(e) => { e.stopPropagation(); setSelected(c.id); }}>Manage</button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
              {current ? (
                <aside className="drawer">
                  <div className="d-head">
                    <button type="button" className="close" onClick={() => setSelected(null)} aria-label="Close creator detail">×</button>
                    <p className="eyebrow">Creator Detail</p>
                    <h2>{current.full_name}</h2>
                    <div className="hd">{current.email}</div>
                    <SocialLinks creator={current} />
                    <div className="d-meta"><span className="badge">{STAGE_LABEL[current.stage]}</span><span className="loc">{current.location_label || current.country}</span></div>
                    <p className="hd">{current.address_line || "Address chosen in the Creator Hub"}</p>
                    <p className="hd">Stage 1 Creator Pack: {current.stage1_product_title || "Choose your Creator Pack in the Creator Hub"}{current.stage1_variant_title && current.stage1_product_title && !current.stage1_product_title.includes(" + ") ? ` · ${current.stage1_variant_title}` : ""}</p>
                    {current.content_links ? <p className="hd">{current.content_links}</p> : null}
                    {current.terms_accepted_at ? <p className="hd">Terms accepted: {new Date(current.terms_accepted_at).toLocaleString()}</p> : null}
                    {onboardingStatus(current) ? <p className="hd">{onboardingStatus(current)}</p> : null}
                    {current.stage !== "pending" && current.stage !== "declined" ? (
                      <button type="button" className="mini" onClick={() => previewCreator(current.id)}>Preview as Creator</button>
                    ) : null}
                    {onboardingStatus(current) === "Awaiting agreement" ? (
                      <button type="button" className="mini" onClick={() => act("resend_acceptance", current.id)}>Resend acceptance email</button>
                    ) : null}
                    {current.notes ? <p className="hd">{current.notes}</p> : null}
                    {current.stage !== "pending" && current.stage !== "declined" ? (
                      <div className="collabs-row">
                        <input
                          value={codeDraft[current.id] ?? current.discount_code ?? ""}
                          onChange={(e) => setCodeDraft((prev) => ({ ...prev, [current.id]: e.target.value.toUpperCase() }))}
                          aria-label={`Discount code for ${current.full_name}`}
                        />
                        <button type="button" className="mini solid" onClick={() => act("update_discount_code", current.id, { code: codeDraft[current.id] ?? current.discount_code ?? "" })}>Save code</button>
                      </div>
                    ) : null}
                    {current.referral_link ? <p className="hd">{current.referral_link}</p> : null}
                    {current.payout_email ? <p className="hd">Payout: {current.payout_method} · {current.payout_email}</p> : null}
                    <p className="hd">Paid ad bonuses earned: {uploads.filter((u) => u.creator_id === current.id && u.scaled_paid_ad).length}</p>
                  </div>
                  <div className="d-sec">
                    <h3>Content &amp; Paid Ad Bonus <span>{uploads.filter((u) => u.creator_id === current.id && u.scaled_paid_ad).length}</span></h3>
                    {uploads.filter((u) => u.creator_id === current.id).length === 0 ? <p className="d-none">No content uploaded yet.</p> : null}
                    {uploads.filter((u) => u.creator_id === current.id).map((u) => (
                      <div className="c-row" key={u.id}>
                        <div className="thumb">{u.mime_type.startsWith("video/") ? null : <img src={`/api/files/${u.id}`} alt="" />}</div>
                        <div><div className="t">{u.title}</div><div className="m">{u.scaled_paid_ad ? "Scaled Paid Ad ($200 Bonus Earned)" : u.status}</div></div>
                        <button type="button" className={`mini${u.scaled_paid_ad ? " solid" : ""}`} onClick={() => { if (u.scaled_paid_ad || window.confirm("Mark this as a scaled paid ad? This emails the creator about the US$200 cash bonus.")) void act("toggle_scaled_ad", u.id); }}>{u.scaled_paid_ad ? "Scaled Paid Ad ($200 Bonus Earned)" : "Mark Scaled Paid Ad ($200 Bonus Earned)"}</button>
                      </div>
                    ))}
                  </div>
                  <div className="d-sec">
                    <h3>Gifts Received <span>{orders.filter((o) => o.creator_id === current.id).length}</span></h3>
                    {orders.filter((o) => o.creator_id === current.id).map((o) => (
                      <div className="g-row" key={o.id}>
                        <div className="thumb">{o.product_image ? <img src={o.product_image} alt="" /> : null}</div>
                        <div><div className="t">{o.product_title}{o.variant_title ? ` · ${o.variant_title}` : ""}</div><div className="m">{o.shopify_order_ref || "Awaiting Shopify order"} · {giftStatusLabel(o.status)}</div>{giftTrackingVisible(o.status) ? <GiftTracking compact status={o.status} fulfillments={parseFulfillments(o.fulfillments_json)} trackingNumber={o.tracking_number} trackingUrl={o.tracking_url} /> : null}{shopifyAdminOrderUrl(o.shopify_order_id) ? <a className="hd" href={shopifyAdminOrderUrl(o.shopify_order_id) || "#"} target="_blank" rel="noreferrer">Open in Shopify admin</a> : null}</div>
                        {giftAwaitingAdmin(o.status) ? (
                          <div className="acts">
                            <button type="button" className="mini solid" onClick={() => act("approve_gift", o.id)}>Approve &amp; Create Shopify Gift Order</button>
                            {o.status !== "held" ? <button type="button" className="mini" onClick={() => act("hold_gift", o.id)}>Hold</button> : null}
                            <button type="button" className="mini" onClick={() => act("decline_gift", o.id)}>Decline</button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  <div className="d-prog">
                    <h3>Progression</h3>
                    {current.stage === "pending" ? (
                      <div className="approve-row">
                        <button type="button" className="prog-btn" disabled={approvingId === current.id} onClick={() => acceptCreator(current)}><b>Accept creator</b><small>Sends their acceptance email. They sign the agreement before choosing a Creator Pack.</small></button>
                        <button type="button" className="prog-btn alt" onClick={() => act("decline", current.id)}><b>Decline</b><small>Politely declines this application.</small></button>
                      </div>
                    ) : current.stage === "declined" ? <p className="prog-note">This application was declined.</p> : (
                      <>
                        <button type="button" className="prog-btn" disabled={current.stage !== "s1"} onClick={() => { if (window.confirm("Send the Stage 2 invite email to this creator?")) void act("stage2", current.id); }}><b>{current.stage === "s1" ? "Invite to Stage 2" : "Stage 2 Unlocked"}</b><small>Unlocks Golf Bags, Heavy Punching Bags &amp; full pack + auto-generates Stage 2 addendum.</small></button>
                        <label className="prog-note">Paid program duration
                          <select value={paidMonths} onChange={(e) => setPaidMonths(Number(e.target.value))} style={{ marginLeft: 8 }}>
                            <option value={3}>3 months</option><option value={4}>4 months</option><option value={5}>5 months</option><option value={6}>6 months</option>
                          </select>
                        </label>
                        <textarea value={paidTerms} onChange={(e) => setPaidTerms(e.target.value)} style={{ width: "100%", minHeight: 72, marginTop: 8 }} />
                        <button type="button" className="prog-btn alt" disabled={current.stage === "paid"} onClick={() => { if (window.confirm("Send the Paid Ambassador invite email to this creator?")) void act("paid", current.id, { months: paidMonths, terms: paidTerms }); }}><b>{current.stage === "paid" ? "In Paid Ambassador Program (3–6 mo)" : "Invite to Paid Ambassador Program (3–6 mo)"}</b><small>By MVP discretion — triggers the Paid Ambassador agreement.</small></button>
                      </>
                    )}
                  </div>
                </aside>
              ) : null}
            </div>
          </section>
        ) : null}

        {tab === "gifts" ? (
          <section>
            <div className="view-head"><div><p className="eyebrow">Gifts Received</p><h1>Gifted <em>pieces</em></h1><p>Approved creators place $0 VIP Shopify orders from the Creator Hub. Any leftover pending requests can still be approved here.</p></div></div>
            <div className="panel">
              <table className="desk gift-tbl">
                <thead><tr><th>Order</th><th>Date</th><th>Creator</th><th>Items</th><th>Shipping</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {orders.map((o) => {
                    const creator = creators.find((c) => c.id === o.creator_id);
                    const items = parseStage1Bag(o.bag_json);
                    const adminUrl = shopifyAdminOrderUrl(o.shopify_order_id);
                    return (
                      <tr key={o.id} className={giftAwaitingAdmin(o.status) ? "gift-pending" : undefined}>
                        <td>{o.shopify_order_ref || "—"}{adminUrl ? <div><a href={adminUrl} target="_blank" rel="noreferrer">Open in Shopify admin</a></div> : null}</td>
                        <td>{o.created_at ? new Date(o.created_at).toLocaleString() : "—"}</td>
                        <td>{creator?.full_name}<div className="hd">{creator?.email}</div>{creator ? <SocialLinks creator={creator} /> : null}</td>
                        <td>
                          {items.length > 0 ? items.map((item) => (
                            <div key={`${item.productId}-${item.variantId}`}>{item.productTitle}{item.variantTitle ? ` · ${item.variantTitle}` : ""} × {bagItemQuantity(item)} · ${formatUsd(item.rrpUsd * bagItemQuantity(item))} USD RRP</div>
                          )) : <div>{o.product_title}{o.variant_title ? ` · ${o.variant_title}` : ""}</div>}
                        </td>
                        <td style={{ whiteSpace: "pre-line" }}>{o.shipping_address || "—"}</td>
                        <td>
                          {giftStatusLabel(o.status)}{!giftTrackingVisible(o.status) && o.tracking_number ? ` · ${o.tracking_number}` : ""}
                          {giftTrackingVisible(o.status) ? <GiftTracking compact status={o.status} fulfillments={parseFulfillments(o.fulfillments_json)} trackingNumber={o.tracking_number} trackingUrl={o.tracking_url} /> : null}
                        </td>
                        <td>
                          <div className="acts">
                            {giftAwaitingAdmin(o.status) ? (
                              <>
                                <button type="button" className="mini solid" onClick={() => act("approve_gift", o.id)}>Approve &amp; Create Shopify Gift Order</button>
                                {o.status !== "held" ? <button type="button" className="mini" onClick={() => act("hold_gift", o.id)}>Hold</button> : null}
                                <button type="button" className="mini" onClick={() => act("decline_gift", o.id)}>Decline</button>
                              </>
                            ) : null}
                            {giftCanFulfil(o.status) ? (
                              <>
                                <button type="button" className="mini" onClick={() => { const tracking = promptTracking(o.tracking_number); if (tracking === null) return; void act("dispatch", o.id, { tracking }); }}>Mark dispatched</button>
                                <button type="button" className="mini" onClick={() => act("deliver", o.id)}>Mark delivered</button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="mlist">
                {orders.map((o) => {
                  const creator = creators.find((c) => c.id === o.creator_id);
                  return (
                    <article className={`mrow${giftAwaitingAdmin(o.status) ? " gift-pending" : ""}`} key={o.id}>
                      <div className="t">{o.shopify_order_ref || "Awaiting Shopify order"} · {o.product_title}{o.variant_title ? ` · ${o.variant_title}` : ""}</div>
                      <div className="m">{creator?.full_name} · {creator?.email} · {o.created_at ? new Date(o.created_at).toLocaleString() : ""} · {giftStatusLabel(o.status)}{!giftTrackingVisible(o.status) && o.tracking_number ? ` · ${o.tracking_number}` : ""}</div>
                      {parseStage1Bag(o.bag_json).map((item) => (
                        <div className="m" key={`${o.id}-${item.productId}-${item.variantId}`}>{item.productTitle} × {bagItemQuantity(item)} · ${formatUsd(item.rrpUsd * bagItemQuantity(item))} USD RRP</div>
                      ))}
                      {o.shipping_address ? <div className="m" style={{ whiteSpace: "pre-line" }}>{o.shipping_address}</div> : null}
                      {giftTrackingVisible(o.status) ? <GiftTracking compact status={o.status} fulfillments={parseFulfillments(o.fulfillments_json)} trackingNumber={o.tracking_number} trackingUrl={o.tracking_url} /> : null}
                      {shopifyAdminOrderUrl(o.shopify_order_id) ? <p><a href={shopifyAdminOrderUrl(o.shopify_order_id) || "#"} target="_blank" rel="noreferrer">Open in Shopify admin</a></p> : null}
                      {creator ? <SocialLinks creator={creator} /> : null}
                      <div className="acts">
                        {giftAwaitingAdmin(o.status) ? (
                          <>
                            <button type="button" className="mini solid" onClick={() => act("approve_gift", o.id)}>Approve &amp; Create Shopify Gift Order</button>
                            {o.status !== "held" ? <button type="button" className="mini" onClick={() => act("hold_gift", o.id)}>Hold</button> : null}
                            <button type="button" className="mini" onClick={() => act("decline_gift", o.id)}>Decline</button>
                          </>
                        ) : null}
                        {giftCanFulfil(o.status) ? (
                          <>
                            <button type="button" className="mini" onClick={() => { const tracking = promptTracking(o.tracking_number); if (tracking === null) return; void act("dispatch", o.id, { tracking }); }}>Mark dispatched</button>
                            <button type="button" className="mini" onClick={() => act("deliver", o.id)}>Mark delivered</button>
                          </>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {tab === "content" ? (
          <section>
            <div className="view-head"><div><p className="eyebrow">Content Library</p><h1>Content produced <em>&amp; shared</em></h1><p>Uploaded creator stills and videos. Mark a piece Scaled Paid Ad ($200 Bonus Earned) once it scales past US$1,000 in paid ad spend.</p></div></div>
            <p className="prog-note" style={{ marginBottom: 18 }}>{uploads.filter((u) => u.scaled_paid_ad).length} asset{uploads.filter((u) => u.scaled_paid_ad).length === 1 ? "" : "s"} marked for the US$200 paid ad bonus.</p>
            <div className="cgrid">
              {uploads.map((u) => {
                const creator = creators.find((c) => c.id === u.creator_id);
                return (
                  <article className="ccard" key={u.id}>
                    <div className="ph">
                      {u.mime_type.startsWith("video/") ? <video src={`/api/files/${u.id}`} controls preload="none" style={{ width: "100%", height: "100%" }} /> : <a href={`/api/files/${u.id}`} target="_blank" rel="noreferrer"><img src={`/api/files/${u.id}`} alt={u.title} loading="lazy" /></a>}
                    </div>
                    <div className="body">
                      <span className="ty">{u.kind}</span>
                      <div className="t">{u.title}</div>
                      <div className="m">{creator?.full_name} · {u.status}{u.scaled_paid_ad ? " · Scaled Paid Ad ($200 Bonus Earned)" : ""}</div>
                      <div className="foot">
                        <div className="btns">
                          {u.status !== "approved" ? <button type="button" className="mini solid" onClick={() => act("approve_content", u.id)}>Approve</button> : null}
                          {u.status !== "changes" ? <button type="button" className="mini" onClick={() => { const note = window.prompt("Optional note for the creator", ""); if (note === null) return; void act("revise_content", u.id, { note }); }}>Request Revision</button> : null}
                          <button type="button" className={`mini bonus${u.scaled_paid_ad ? " solid" : ""}`} onClick={() => { if (u.scaled_paid_ad || window.confirm("Mark this as a scaled paid ad? This emails the creator about the US$200 cash bonus.")) void act("toggle_scaled_ad", u.id); }}>{u.scaled_paid_ad ? "Scaled Paid Ad ($200 Bonus Earned)" : "Mark Scaled Paid Ad ($200 Bonus Earned)"}</button>
                          <a className="mini" href={`/api/files/${u.id}`} download>Download</a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {tab === "contracts" ? (
          <section>
            <div className="view-head"><div><p className="eyebrow">Contracts Hub · Auto-Generated &amp; Stored</p><h1>Creator <em>agreements</em></h1></div></div>
            <div className="k-summary">
              <div><b>{contracts.length}</b><span>Agreements Stored</span></div>
              <div><b>{contracts.filter((c) => c.status === "signed").length}</b><span>Signed</span></div>
              <div><b>{contracts.filter((c) => c.status !== "signed").length}</b><span>Awaiting Signature</span></div>
            </div>
            <div className="panel">
              <table className="desk k-tbl">
                <thead><tr><th>Agreement</th><th>Creator</th><th>Status</th><th>Date</th><th className="r">Actions</th></tr></thead>
                <tbody>
                  {contracts.map((k) => (
                    <tr key={k.id}>
                      <td><div className="t">{k.title}</div><div className="ref">{k.reference}</div></td>
                      <td>{creators.find((c) => c.id === k.creator_id)?.full_name}</td>
                      <td>{k.status}</td>
                      <td>{new Date(k.signed_at || k.created_at).toLocaleDateString()}</td>
                      <td className="r"><a className="mini" href={`/api/agreements/${k.id}`} target="_blank" rel="noreferrer">View</a> <a className="mini" href={`/api/agreements/${k.id}?download=1`}>Download</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mlist">
                {contracts.map((k) => (
                  <article className="mrow" key={k.id}>
                    <div className="t">{k.title}</div>
                    <div className="m">{creators.find((c) => c.id === k.creator_id)?.full_name} · {k.status} · {k.reference} · {new Date(k.signed_at || k.created_at).toLocaleDateString()}</div>
                    <div className="acts">
                      <a className="mini" href={`/api/agreements/${k.id}`} target="_blank" rel="noreferrer">View</a>
                      <a className="mini" href={`/api/agreements/${k.id}?download=1`}>Download</a>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {tab === "payouts" ? (
          <section>
            <div className="view-head">
              <div>
                <p className="eyebrow">Monthly payouts</p>
                <h1>Affiliate <em>ledger</em></h1>
                <p>15% commission on net product sales, held for 30 days, then ready to pay. Sync Shopify orders to refresh attribution, refunds, and cancellations.</p>
              </div>
            </div>
            <div className="collabs-row" style={{ marginBottom: 18 }}>
              <button type="button" className="mini solid" onClick={() => act("sync_orders", "shopify")}>Sync Shopify Orders</button>
              <a className="mini" href="/api/admin/payouts/export">Export Monthly Payout CSV</a>
            </div>
            <div className="panel">
              <table className="desk">
                <thead><tr><th>Creator</th><th>Payout method</th><th>Pending</th><th>Approved to pay</th><th>Paid</th><th>Mark paid</th></tr></thead>
                <tbody>
                  {payouts.map((row) => (
                    <tr key={row.creatorId}>
                      <td><div className="who"><span className="nm">{row.name}</span><span className="hd">{row.discountCode || "No code yet"}</span></div></td>
                      <td>{row.payoutEmail ? `${row.payoutMethod} · ${row.payoutEmail}` : "Not saved"}</td>
                      <td>{money(row.pendingCents)}</td>
                      <td>{money(row.approvedCents)}</td>
                      <td>{money(row.paidCents)}</td>
                      <td>
                        <div className="collabs-row">
                          <input value={payAmount[row.creatorId] ?? (row.approvedCents / 100).toFixed(2)} onChange={(e) => setPayAmount((prev) => ({ ...prev, [row.creatorId]: e.target.value }))} aria-label={`Payout amount for ${row.name}`} />
                          <input value={payNote[row.creatorId] ?? ""} onChange={(e) => setPayNote((prev) => ({ ...prev, [row.creatorId]: e.target.value }))} placeholder="Reference note" aria-label={`Payout note for ${row.name}`} />
                          <button type="button" className="mini solid" disabled={row.approvedCents <= 0} onClick={() => act("mark_paid", row.creatorId, { amount: Number(payAmount[row.creatorId] ?? (row.approvedCents / 100).toFixed(2)), note: payNote[row.creatorId] || "" })}>Mark Paid</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mlist">
                {payouts.map((row) => (
                  <article className="mrow" key={row.creatorId}>
                    <div className="t">{row.name}</div>
                    <div className="m">{row.payoutEmail ? `${row.payoutMethod} · ${row.payoutEmail}` : "Payout method not saved"} · Pending {money(row.pendingCents)} · Approved {money(row.approvedCents)} · Paid {money(row.paidCents)}</div>
                    <div className="acts">
                      <button type="button" className="mini solid" disabled={row.approvedCents <= 0} onClick={() => act("mark_paid", row.creatorId, { amount: row.approvedCents / 100, note: payNote[row.creatorId] || "" })}>Mark Paid</button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {tab === "emails" ? (
          <section>
            <div className="view-head"><div><p className="eyebrow">Email Flow</p><h1>Email <em>Log</em></h1><p>Every lifecycle email is stored here, including preview sends before live credentials are connected.</p></div></div>
            <div className="panel">
              <table className="desk">
                <thead><tr><th>Template</th><th>Recipient</th><th>Subject</th><th>Status</th><th>When</th></tr></thead>
                <tbody>
                  {emails.map((e) => (
                    <tr key={e.id} onClick={() => setEmailView(e)}>
                      <td>{emailLabel(e.template)}</td><td>{e.recipient}</td><td>{e.subject}</td><td>{e.status} · {e.provider}</td><td>{new Date(e.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mlist">
                {emails.map((e) => (
                  <article className="mrow" key={e.id} onClick={() => setEmailView(e)}>
                    <div className="t">{e.subject}</div>
                    <div className="m">{emailLabel(e.template)} · {e.recipient} · {e.status} · {e.provider} · {new Date(e.created_at).toLocaleString()}</div>
                  </article>
                ))}
              </div>
            </div>
            {emailView ? (
              <div className="panel" style={{ marginTop: 24, padding: 24 }}>
                <h2>{emailView.subject}</h2>
                <iframe title="Email preview" srcDoc={emailView.body_html} style={{ width: "100%", minHeight: 360, border: "1px solid rgba(1,51,8,.14)", background: "#fff" }} />
              </div>
            ) : null}
          </section>
        ) : null}
      </main>
      <footer>Modest Vintage Player · Admin · MVP Creators Club</footer>
      {toast ? <div className="toast show">{toast}</div> : null}
    </>
  );
}

function money(cents: number): string {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

function SocialLinks({ creator }: { creator: Pick<Creator, "instagram" | "tiktok" | "youtube"> }) {
  const links = socialLinks(creator);
  if (links.length === 0) return null;
  return (
    <p className="social-links">
      {links.map((link) => (
        <a key={link.network} href={link.href} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>
          {link.label} {link.display}
        </a>
      ))}
    </p>
  );
}
