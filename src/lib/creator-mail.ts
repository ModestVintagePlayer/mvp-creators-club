import { sql, sqlOne } from "./db";
import { sendAndLog, type EmailTemplate } from "./email";
import {
  cashBonusEmail,
  contentApprovedEmail,
  contentChangesEmail,
  contentReceivedEmail,
  kitDeliveredEmail,
  payoutSentEmail,
} from "./mail-templates";
import { sportLabelList } from "./catalog";

type BatchType = "content_received" | "content_approved" | "content_changes";

type BatchPayload = {
  type: BatchType;
  creatorId: string;
  uploadIds: string[];
  notes: Record<string, string>;
  origin: string;
  generation: string;
};

const timers = new Map<string, ReturnType<typeof setTimeout>>();
let recovered = false;

export function mailBatchMs(): number {
  const raw = Number(process.env.EMAIL_BATCH_MS);
  return Number.isFinite(raw) && raw >= 0 ? raw : 5 * 60 * 1000;
}

function batchKey(type: BatchType, creatorId: string): string {
  return `mail_batch:${type}:${creatorId}`;
}

function sentKey(generation: string): string {
  return `mail_sent:${generation}`;
}

export async function scheduleCreatorMailBatch(input: {
  type: BatchType;
  creatorId: string;
  uploadId: string;
  note?: string;
  origin: string;
}): Promise<void> {
  await recoverMailBatches().catch(() => undefined);
  const key = batchKey(input.type, input.creatorId);
  const existing = await sqlOne<{ value: string }>("select value from app_kv where key = $1", [key]);
  const previous = parseBatch(existing?.value);
  const uploadIds = Array.from(new Set([...(previous?.uploadIds || []), input.uploadId]));
  const notes = { ...(previous?.notes || {}) };
  if (input.note?.trim()) notes[input.uploadId] = input.note.trim();
  const payload: BatchPayload = {
    type: input.type,
    creatorId: input.creatorId,
    uploadIds,
    notes,
    origin: input.origin,
    generation: previous?.generation || `gen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  };
  await sql(
    `insert into app_kv (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(payload)],
  );
  armTimer(key, mailBatchMs());
}

function parseBatch(value: string | undefined): BatchPayload | null {
  if (!value || value.startsWith("sending:")) {
    const raw = value?.startsWith("sending:") ? value.slice("sending:".length) : value;
    if (!raw) return null;
    try {
      return JSON.parse(raw) as BatchPayload;
    } catch {
      return null;
    }
  }
  try {
    return JSON.parse(value) as BatchPayload;
  } catch {
    return null;
  }
}

function armTimer(key: string, delay: number) {
  const current = timers.get(key);
  if (current) clearTimeout(current);
  timers.set(
    key,
    setTimeout(() => {
      void flushBatch(key).catch(() => undefined);
    }, delay),
  );
}

export async function recoverMailBatches(): Promise<void> {
  if (recovered) return;
  const rows = await sql<{ key: string; value: string; updated_at: string }>(
    "select key, value, updated_at from app_kv where key like 'mail_batch:%'",
  );
  recovered = true;
  const quiet = mailBatchMs();
  for (const row of rows) {
    const age = Date.now() - new Date(row.updated_at).getTime();
    armTimer(row.key, Math.max(0, quiet - age));
  }
}

async function flushBatch(key: string): Promise<void> {
  const row = await sqlOne<{ value: string; updated_at: string }>("select value, updated_at from app_kv where key = $1", [key]);
  if (!row) return;
  const quiet = mailBatchMs();
  const age = Date.now() - new Date(row.updated_at).getTime();
  if (age < quiet - 25) {
    armTimer(key, quiet - age);
    return;
  }
  const claimed = await sqlOne<{ value: string }>(
    `update app_kv set value = $3, updated_at = updated_at
     where key = $1 and updated_at = $2 and value not like 'sending:%'
     returning value`,
    [key, row.updated_at, `sending:${row.value}`],
  );
  const payload = parseBatch(claimed?.value || (row.value.startsWith("sending:") ? row.value : ""));
  if (!payload) return;
  if (!claimed && !row.value.startsWith("sending:")) return;

  const already = await sqlOne<{ key: string }>("select key from app_kv where key = $1", [sentKey(payload.generation)]);
  if (already) {
    await sql("delete from app_kv where key = $1", [key]);
    return;
  }

  try {
    await sendBatch(payload);
    await sql(
      `insert into app_kv (key, value, updated_at) values ($1, '1', now())
       on conflict (key) do nothing`,
      [sentKey(payload.generation)],
    );
    await sql("delete from app_kv where key = $1", [key]);
  } catch {
    await sql("update app_kv set value = $2, updated_at = now() where key = $1", [key, JSON.stringify(payload)]).catch(() => undefined);
    armTimer(key, quiet);
  }
}

async function sendBatch(payload: BatchPayload): Promise<void> {
  const creator = await sqlOne<{
    id: string;
    email: string;
    full_name: string;
    sports: string[];
    stage: string;
  }>("select id, email, full_name, sports, stage from creators where id = $1", [payload.creatorId]);
  if (!creator || payload.uploadIds.length === 0) return;

  const uploads = await sql<{ id: string; kind: string; status: string }>(
    "select id, kind, status from content_uploads where creator_id = $1 and id = any($2::text[])",
    [creator.id, payload.uploadIds],
  );
  const sports = sportLabelList(creator.sports || []);

  if (payload.type === "content_received") {
    const received = uploads;
    if (received.length === 0) return;
    const totals = await contentTotals(creator.id, creator.stage);
    const mail = contentReceivedEmail({
      name: creator.full_name,
      sports,
      photos: received.filter((item) => item.kind !== "video").length,
      videos: received.filter((item) => item.kind === "video").length,
      photoTotal: totals.photos,
      videoTotal: totals.videos,
      origin: payload.origin,
    });
    await sendCreatorMail("content_received", creator.id, creator.email, mail);
    return;
  }

  const wanted = payload.type === "content_approved" ? "approved" : "changes";
  const current = uploads.filter((item) => item.status === wanted);
  if (current.length === 0) return;
  const photos = current.filter((item) => item.kind !== "video").length;
  const videos = current.filter((item) => item.kind === "video").length;
  if (payload.type === "content_approved") {
    const mail = contentApprovedEmail({ name: creator.full_name, sports, photos, videos, origin: payload.origin });
    await sendCreatorMail("content_approved", creator.id, creator.email, mail);
    return;
  }
  const notes = current.map((item) => payload.notes[item.id] || "").filter(Boolean);
  const mail = contentChangesEmail({ name: creator.full_name, photos, videos, notes, origin: payload.origin });
  await sendCreatorMail("content_changes", creator.id, creator.email, mail);
}

async function contentTotals(creatorId: string, stage: string): Promise<{ photos: number; videos: number }> {
  const rows = await sql<{ kind: string }>(
    `select kind from content_uploads
     where creator_id = $1 and status <> 'changes' and coalesce(stage, 's1') = $2`,
    [creatorId, stage === "s2" || stage === "paid" ? "s2" : "s1"],
  );
  return {
    photos: rows.filter((row) => row.kind !== "video").length,
    videos: rows.filter((row) => row.kind === "video").length,
  };
}

async function sendCreatorMail(
  template: EmailTemplate,
  creatorId: string,
  to: string,
  mail: { subject: string; html: string; text: string },
): Promise<void> {
  const result = await sendAndLog({ template, to, creatorId, ...mail });
  if (result.status === "failed") throw new Error("Email send failed");
}

export async function sendKitDeliveredEmail(orderId: string, origin: string): Promise<void> {
  const order = await sqlOne<{ creator_id: string; stage: string }>(
    "select creator_id, stage from gift_orders where id = $1",
    [orderId],
  );
  if (!order) return;
  const creator = await sqlOne<{ id: string; email: string; full_name: string; sports: string[] }>(
    "select id, email, full_name, sports from creators where id = $1",
    [order.creator_id],
  );
  if (!creator) return;
  const mail = kitDeliveredEmail({
    name: creator.full_name,
    sports: sportLabelList(creator.sports || []),
    stage: order.stage === "s2" ? "s2" : "s1",
    origin,
  });
  await sendAndLog({ template: "kit_delivered", to: creator.email, creatorId: creator.id, ...mail });
}

export async function sendCashBonusEmail(uploadId: string, origin: string): Promise<void> {
  const claimed = await sqlOne<{ key: string }>(
    `insert into app_kv (key, value, updated_at) values ($1, '1', now())
     on conflict (key) do nothing
     returning key`,
    [`bonus_mail:${uploadId}`],
  );
  if (!claimed) return;
  const upload = await sqlOne<{ creator_id: string }>("select creator_id from content_uploads where id = $1", [uploadId]);
  if (!upload) return;
  const creator = await sqlOne<{ id: string; email: string; full_name: string; payout_method: string | null; payout_email: string | null }>(
    "select id, email, full_name, payout_method, payout_email from creators where id = $1",
    [upload.creator_id],
  );
  if (!creator) return;
  const mail = cashBonusEmail({
    name: creator.full_name,
    hasPayoutMethod: Boolean(creator.payout_method && creator.payout_email),
    origin,
  });
  await sendAndLog({ template: "cash_bonus", to: creator.email, creatorId: creator.id, ...mail });
}

export async function sendPayoutSentEmail(input: {
  creatorId: string;
  amountCents: number;
  method: string | null;
  paidAt: string;
  origin: string;
}): Promise<void> {
  const creator = await sqlOne<{ id: string; email: string; full_name: string }>(
    "select id, email, full_name from creators where id = $1",
    [input.creatorId],
  );
  if (!creator) return;
  const mail = payoutSentEmail({
    name: creator.full_name,
    amountCents: input.amountCents,
    method: input.method,
    paidAt: input.paidAt,
    origin: input.origin,
  });
  await sendAndLog({ template: "payout_sent", to: creator.email, creatorId: creator.id, ...mail });
}
