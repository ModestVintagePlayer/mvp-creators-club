import nodemailer from "nodemailer";
import { sql } from "./db";
import { redactEmailSecrets } from "./email-redact";
import { newId } from "./ids";

export type EmailTemplate =
  | "application_received"
  | "application_approved"
  | "agreement_signed"
  | "application_declined"
  | "kit_dispatched"
  | "stage2_invite"
  | "stage3_invite"
  | "magic_link"
  | "admin_magic_link"
  | "admin_application_ping"
  | "gift_order_pending"
  | "gift_order_placed"
  | "content_uploaded"
  | "content_received"
  | "content_approved"
  | "content_changes"
  | "kit_delivered"
  | "cash_bonus"
  | "payout_sent";

type SendInput = {
  template: EmailTemplate;
  to: string;
  subject: string;
  html: string;
  text: string;
  creatorId?: string;
};

export function emailTransportReady(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim());
}

export async function sendAndLog(input: SendInput): Promise<{ status: string; provider: string }> {
  let status = "logged";
  let provider = "log";
  let error: string | null = null;

  try {
    if (process.env.RESEND_API_KEY?.trim()) {
      provider = "resend";
      await sendResend(input);
      status = "sent";
    } else if (process.env.SMTP_HOST?.trim()) {
      provider = "smtp";
      await sendSmtp(input);
      status = "sent";
    }
  } catch (err) {
    status = "failed";
    error = err instanceof Error ? err.message : "Email send failed";
  }

  await sql(
    `insert into email_log (id, template, recipient, subject, body_html, body_text, status, provider, error, creator_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      newId("eml"),
      input.template,
      input.to,
      input.subject,
      redactEmailSecrets(input.html),
      redactEmailSecrets(input.text),
      status,
      provider,
      error,
      input.creatorId ?? null,
    ],
  );
  return { status, provider };
}

async function sendResend(input: SendInput): Promise<void> {
  const from = process.env.EMAIL_FROM?.trim() || "Modest Vintage Player <athletes@themvp.co.nz>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend returned ${response.status}: ${body.slice(0, 180)}`);
  }
}

async function sendSmtp(input: SendInput): Promise<void> {
  const port = Number(process.env.SMTP_PORT || "587");
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM?.trim() || "Modest Vintage Player <athletes@themvp.co.nz>",
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
}
