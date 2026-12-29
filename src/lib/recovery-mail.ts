export function recoveryMailConfigured() {
  return Boolean(process.env.BREVO_API_KEY?.trim() && process.env.RECOVERY_FROM_EMAIL?.trim());
}
export type RecoveryMail = { email: string; subject: string; text: string };
export async function sendRecoveryMail(mail: RecoveryMail) {
  if (!recoveryMailConfigured()) throw new Error("Recovery email not configured");
  // No credentials, recipient addresses or tokens are written to application logs.
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { email: process.env.RECOVERY_FROM_EMAIL!, name: "Jadwal Kamera" },
      to: [{ email: mail.email }],
      subject: mail.subject,
      textContent: mail.text,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Recovery email delivery rejected");
}
