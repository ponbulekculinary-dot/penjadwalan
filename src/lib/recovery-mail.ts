import nodemailer from "nodemailer";

export function recoveryMailConfigured() {
  return Boolean(process.env.RECOVERY_SMTP_USER?.trim() && process.env.RECOVERY_SMTP_KEY?.trim() && process.env.RECOVERY_FROM_EMAIL?.trim());
}
export type RecoveryMail = { email: string; subject: string; text: string };
export async function sendRecoveryMail(mail: RecoveryMail) {
  if (!recoveryMailConfigured()) throw new Error("Recovery email not configured");
  // SMTP credentials are send-only; no account, contact or log management access.
  // Always require STARTTLS, and await delivery acceptance before returning.
  const transporter = nodemailer.createTransport({
    host: "smtp-relay.brevo.com",
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: process.env.RECOVERY_SMTP_USER!, pass: process.env.RECOVERY_SMTP_KEY! },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    logger: false,
    debug: false,
  });
  try {
    const info = await transporter.sendMail({
      from: { name: "Jadwal Kamera", address: process.env.RECOVERY_FROM_EMAIL! },
      to: mail.email,
      subject: mail.subject,
      text: mail.text,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    if (!info.accepted.length || info.rejected.length) throw new Error("Recovery email delivery rejected");
  } finally {
    transporter.close();
  }
}
