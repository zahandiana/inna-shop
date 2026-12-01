import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Trimitere e-mail prin SMTP (orice furnizor: Gmail Workspace, Brevo, SES, hosting).
 * Fără SMTP_HOST în .env, mesajele doar se afișează în log (dezvoltare).
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, SHOP_NOTIFY_EMAIL
 */
let transport: Transporter | null | undefined;

function getTransport() {
  if (transport !== undefined) return transport;
  transport = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      })
    : null;
  return transport;
}

export type MailAttachment = { filename: string; content: Buffer; contentType?: string };

export async function sendMail(msg: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
}) {
  const t = getTransport();
  if (!t) {
    console.info(
      `[mail] (SMTP neconfigurat) către ${msg.to}: ${msg.subject}${msg.attachments?.length ? ` [+${msg.attachments.map((a) => a.filename).join(", ")}]` : ""}`,
    );
    return false;
  }
  try {
    await t.sendMail({ from: process.env.MAIL_FROM ?? process.env.SMTP_USER, ...msg });
    return true;
  } catch (e) {
    // Un e-mail eșuat nu trebuie să anuleze comanda.
    console.error("[mail] trimitere eșuată:", (e as Error).message);
    return false;
  }
}
