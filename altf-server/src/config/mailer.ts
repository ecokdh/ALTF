import nodemailer from "nodemailer";
import HttpError from "../utils/httpError";

/**
 * 메일 발송 (Gmail SMTP 등). 서버 .env에만 둡니다.
 *  SMTP_HOST=smtp.gmail.com  SMTP_PORT=465  SMTP_USER=보내는 Gmail 주소  SMTP_PASS=Gmail 앱 비밀번호(16자리)
 *  MAIL_FROM="ALTF <보내는 주소>" (선택)
 */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

let cached: Mailer | null = null;
export function getMailer(): Mailer {
  if (!isMailConfigured())
    throw new HttpError(503, "서버 .env에 SMTP_USER·SMTP_PASS가 없어 메일을 보낼 수 없습니다.");
  if (cached) return cached;
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = process.env.SMTP_USER!.trim();
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure: port === 465,
    // Gmail 앱 비밀번호는 4자리씩 띄어 보여 주므로 공백을 지웁니다.
    auth: { user, pass: process.env.SMTP_PASS!.replace(/\s+/g, "") },
  });
  const from = process.env.MAIL_FROM?.trim() || `ALTF <${user}>`;
  cached = {
    async send(message) {
      await transport.sendMail({ from, ...message });
    },
  };
  return cached;
}
