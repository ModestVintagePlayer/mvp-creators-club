import { adminAuthorized } from "@/lib/auth";
import { parseApplicationBody, saveApplication } from "@/lib/applications";
import { sql, sqlOne } from "@/lib/db";
import { scheduleCreatorMailBatch, sendCashBonusEmail, sendPayoutSentEmail } from "@/lib/creator-mail";
import { assertSameOrigin, bad, cleanText, json, publicOrigin } from "@/lib/http";
import { saveInstagramEmbedUrl } from "@/lib/instagram-embed";
import { approveCreator, approveGiftOrder, declineCreator, declineGiftOrder, holdGiftOrder, invitePaid, inviteStage2, markCollabsInvited, markDispatched, markGiftDelivered, resendAcceptanceEmail } from "@/lib/program";
import { ensureCreatorDiscount } from "@/lib/discounts";
import { markCreatorPaid } from "@/lib/payouts";
import { syncShopifyOrders } from "@/lib/affiliate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = cleanText(body?.action, 40);
  const keyAuth = Boolean(request.headers.get("authorization") || request.headers.get("x-admin-key"));
  if (!keyAuth) {
    const blocked = assertSameOrigin(request);
    if (blocked) return blocked;
  }
  if (!(await adminAuthorized(request))) return bad("Admin sign-in required.", 401);
  const id = cleanText(body?.id, 80);
  const origin = publicOrigin(request);

  try {
    if (action === "approve") {
      const result = await approveCreator(id, origin);
      return json({
        ok: true,
        email: result.email,
        emailSent: result.emailSent,
        message: result.emailSent
          ? `Accepted. Acceptance email sent to ${result.email}.`
          : `Accepted, but the acceptance email to ${result.email} could not be sent.`,
      });
    }
    else if (action === "resend_acceptance") {
      const result = await resendAcceptanceEmail(id, origin);
      return json({
        ok: true,
        email: result.email,
        emailSent: result.emailSent,
        message: result.emailSent
          ? `Acceptance email sent to ${result.email}.`
          : `The acceptance email to ${result.email} could not be sent.`,
      });
    }
    else if (action === "decline") await declineCreator(id, origin);
    else if (action === "stage2") {
      const result = await inviteStage2(id, origin);
      return json({
        ok: true,
        email: result.email,
        emailSent: result.emailSent,
        message: result.emailSent
          ? `Stage 2 invite sent to ${result.email}.`
          : `Stage 2 unlocked, but the invite email to ${result.email} could not be sent.`,
      });
    }
    else if (action === "paid") {
      const months = Number(body?.months || 3);
      const terms = cleanText(body?.terms, 1000);
      const result = await invitePaid(id, origin, months, terms);
      return json({
        ok: true,
        email: result.email,
        emailSent: result.emailSent,
        message: result.emailSent
          ? `Paid Ambassador invite sent to ${result.email}.`
          : `Paid Ambassador unlocked, but the invite email to ${result.email} could not be sent.`,
      });
    } else if (action === "approve_content" || action === "revise_content") {
      const note = cleanText(body?.note, 500);
      const status = action === "approve_content" ? "approved" : "changes";
      const current = await sqlOne<{ id: string; creator_id: string; status: string }>(
        "select id, creator_id, status from content_uploads where id = $1",
        [id],
      );
      if (!current) throw new Error("Upload not found.");
      if (current.status === status) return json({ ok: true });
      await sql("update content_uploads set status = $2, review_note = $3, reviewed_at = now() where id = $1", [id, status, note || null]);
      await scheduleCreatorMailBatch({
        type: status === "approved" ? "content_approved" : "content_changes",
        creatorId: current.creator_id,
        uploadId: current.id,
        note: status === "changes" ? note : undefined,
        origin,
      }).catch(() => undefined);
    } else if (action === "toggle_scaled_ad") {
      const current = await sqlOne<{ id: string; scaled_paid_ad: boolean }>(
        "select id, scaled_paid_ad from content_uploads where id = $1",
        [id],
      );
      if (!current) throw new Error("Upload not found.");
      await sql(
        `update content_uploads
         set scaled_paid_ad = not scaled_paid_ad,
             bonus_earned_at = case when scaled_paid_ad then null else now() end
         where id = $1`,
        [id],
      );
      if (!current.scaled_paid_ad) {
        await sendCashBonusEmail(id, origin).catch(() => undefined);
      }
    } else if (action === "approve_gift") {
      await approveGiftOrder(id);
    } else if (action === "hold_gift") {
      await holdGiftOrder(id);
    } else if (action === "decline_gift") {
      await declineGiftOrder(id);
    } else if (action === "dispatch") {
      const tracking = cleanText(body?.tracking, 80);
      await markDispatched(id, tracking === "TRACKING-PENDING" ? "" : tracking, origin);
    } else if (action === "deliver") {
      await markGiftDelivered(id, origin);
    } else if (action === "set_instagram_embed") {
      await saveInstagramEmbedUrl(typeof body?.url === "string" ? body.url : "");
    } else if (action === "mark_collabs_invited") {
      await markCollabsInvited(id, body?.invited !== false, cleanText(body?.code, 80));
    } else if (action === "update_discount_code") {
      await ensureCreatorDiscount(id, cleanText(body?.code, 20));
    } else if (action === "import_applicant") {
      const parsed = parseApplicationBody({ ...body, termsAccepted: body?.termsAccepted !== false });
      if ("error" in parsed) return bad(parsed.error);
      const saved = await saveApplication(parsed, { sendEmails: false });
      if ("error" in saved) return bad(saved.error);
      return json({ ok: true, id: saved.id });
    } else if (action === "sync_orders") {
      const result = await syncShopifyOrders();
      const { syncOpenGiftFulfillments } = await import("@/lib/gift-sync");
      const gifts = await syncOpenGiftFulfillments(origin);
      return json({ ok: true, ...result, giftOrdersScanned: gifts.scanned });
    } else if (action === "mark_paid") {
      const amount = Number(body?.amount);
      const paid = await markCreatorPaid({
        creatorId: id,
        amountCents: Number.isFinite(amount) ? Math.round(amount * 100) : 0,
        referenceNote: cleanText(body?.note, 200),
        paidAt: cleanText(body?.paidAt, 40) || undefined,
      });
      await sendPayoutSentEmail({ creatorId: id, origin, ...paid }).catch(() => undefined);
    } else {
      return bad("Unknown action.");
    }
  } catch (error) {
    return bad(error instanceof Error ? error.message : "Action failed.");
  }

  return json({ ok: true });
}
