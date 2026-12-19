import "server-only";
import nodemailer from "nodemailer";

/**
 * Sends mail through an SMTP account, e.g. Gmail with an app password.
 * Set SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS in Vercel. Mail goes out from SMTP_USER.
 */
export function emailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendMail(opts: {
  to: string; cc?: string; subject: string; text: string; fromName: string; replyTo?: string;
  attachment: { filename: string; content: Buffer };
}) {
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({
    from: { name: opts.fromName, address: process.env.SMTP_USER! },
    to: opts.to,
    cc: opts.cc || undefined,
    replyTo: opts.replyTo,
    subject: opts.subject,
    text: opts.text,
    attachments: [{ filename: opts.attachment.filename, content: opts.attachment.content, contentType: "application/pdf" }],
  });
}
