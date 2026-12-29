import { sql, sqlOne } from "./db";
import { newId } from "./ids";
import { promoteMatureCommissions } from "./affiliate";
import { isEmail } from "./http";

export type PayoutLedgerRow = {
  creatorId: string;
  name: string;
  email: string;
  discountCode: string | null;
  payoutMethod: string | null;
  payoutEmail: string | null;
  pendingCents: number;
  approvedCents: number;
  paidCents: number;
};

export async function payoutLedger(): Promise<PayoutLedgerRow[]> {
  await promoteMatureCommissions();
  const creators = await sql<{
    id: string;
    full_name: string;
    email: string;
    discount_code: string | null;
    payout_method: string | null;
    payout_email: string | null;
  }>(
    `select id, full_name, email, discount_code, payout_method, payout_email
     from creators
     where stage in ('s1', 's2', 'paid')
     order by full_name`,
  );
  const commissions = await sql<{ creator_id: string; status: string; commission_cents: number }>(
    "select creator_id, status, commission_cents from affiliate_orders",
  );
  const payouts = await sql<{ creator_id: string; amount_cents: number }>(
    "select creator_id, amount_cents from payouts",
  );

  return creators.map((creator) => {
    const rows = commissions.filter((row) => row.creator_id === creator.id);
    return {
      creatorId: creator.id,
      name: creator.full_name,
      email: creator.email,
      discountCode: creator.discount_code,
      payoutMethod: creator.payout_method,
      payoutEmail: creator.payout_email,
      pendingCents: rows.filter((row) => row.status === "pending").reduce((sum, row) => sum + Number(row.commission_cents), 0),
      approvedCents: rows.filter((row) => row.status === "approved").reduce((sum, row) => sum + Number(row.commission_cents), 0),
      paidCents: payouts.filter((row) => row.creator_id === creator.id).reduce((sum, row) => sum + Number(row.amount_cents), 0),
    };
  });
}

export function payoutCsv(rows: PayoutLedgerRow[]): string {
  const header = [
    "creator_name",
    "creator_email",
    "discount_code",
    "payout_method",
    "payout_email",
    "pending_commission",
    "approved_to_pay",
    "paid_total",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.name),
        csvCell(row.email),
        csvCell(row.discountCode || ""),
        csvCell(row.payoutMethod || ""),
        csvCell(row.payoutEmail || ""),
        (row.pendingCents / 100).toFixed(2),
        (row.approvedCents / 100).toFixed(2),
        (row.paidCents / 100).toFixed(2),
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function savePayoutMethod(creatorId: string, method: string, email: string): Promise<void> {
  const normalizedMethod = method.trim().toLowerCase();
  if (normalizedMethod !== "paypal" && normalizedMethod !== "wise") {
    throw new Error("Choose PayPal or Wise.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!isEmail(normalizedEmail)) throw new Error("Enter a valid PayPal or Wise email.");
  await sql(
    "update creators set payout_method = $2, payout_email = $3, updated_at = now() where id = $1",
    [creatorId, normalizedMethod, normalizedEmail],
  );
}

export async function markCreatorPaid(input: {
  creatorId: string;
  amountCents: number;
  referenceNote?: string;
  paidAt?: string;
}): Promise<{ amountCents: number; method: string | null; paidAt: string }> {
  await promoteMatureCommissions();
  const creator = await sqlOne<{
    id: string;
    payout_method: string | null;
    payout_email: string | null;
  }>("select id, payout_method, payout_email from creators where id = $1", [input.creatorId]);
  if (!creator) throw new Error("Creator not found");
  const approved = await sql<{ id: string; commission_cents: number }>(
    `select id, commission_cents from affiliate_orders
     where creator_id = $1 and status = 'approved'
     order by order_created_at asc`,
    [input.creatorId],
  );
  const available = approved.reduce((sum, row) => sum + Number(row.commission_cents), 0);
  const amount = Math.round(input.amountCents || available);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("There is no approved balance to pay.");
  if (amount > available) throw new Error("That amount is higher than the approved balance.");

  const selected: string[] = [];
  let remaining = amount;
  for (const row of approved) {
    const commission = Number(row.commission_cents);
    if (commission <= remaining) {
      selected.push(row.id);
      remaining -= commission;
    }
  }
  if (remaining !== 0) {
    throw new Error("Pay an amount that matches whole approved commissions, or pay the full approved balance.");
  }

  const payoutId = newId("pay");
  const paidAt = input.paidAt && !Number.isNaN(Date.parse(input.paidAt)) ? new Date(input.paidAt).toISOString() : new Date().toISOString();
  await sql(
    `insert into payouts (id, creator_id, amount_cents, method, destination_email, reference_note, paid_at)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [payoutId, creator.id, amount, creator.payout_method, creator.payout_email, input.referenceNote || null, paidAt],
  );
  for (const id of selected) {
    await sql(
      "update affiliate_orders set status = 'paid', payout_id = $2, paid_at = $3, updated_at = now() where id = $1 and status = 'approved'",
      [id, payoutId, paidAt],
    );
  }
  return { amountCents: amount, method: creator.payout_method, paidAt };
}
