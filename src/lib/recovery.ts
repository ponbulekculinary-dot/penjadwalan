import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { hashPassword, passwordMatches } from "./password";
import { sendRecoveryMail, type RecoveryMail } from "./recovery-mail";

export const RECOVERY_TTL = 15 * 60 * 1000;
export const RECOVERY_COOLDOWN = 60 * 1000;
export const RECOVERY_WINDOW = 60 * 60 * 1000;
const MAX_SENDS = 3;
export function normalizeRecoveryEmail(email: string) { return email.trim().toLowerCase(); }
export function digestRecoverySecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}
export function newRecoverySecret(purpose: "verify" | "reset") {
  return (purpose === "reset" ? "R!" : "") + randomBytes(18).toString("base64url");
}
function matchesSecret(secret: string, digest: string) {
  return /^[a-f0-9]{64}$/.test(digest) && timingSafeEqual(Buffer.from(digest, "hex"), Buffer.from(digestRecoverySecret(secret), "hex"));
}
type Challenge = { secret_hash: string; password_version: number; expires_at: Date; consumed: boolean };
export function validRecoveryChallenge(challenge: Challenge | null, secret: string, passwordVersion: number, now = new Date()) {
  return !!challenge && !challenge.consumed && challenge.password_version === passwordVersion &&
    challenge.expires_at > now && matchesSecret(secret, challenge.secret_hash);
}
export function recoverySendAllowed(previous: { issued_at: Date; window_start: Date; send_count: number } | null, now = new Date()) {
  return !previous || (now.getTime() - previous.issued_at.getTime() >= RECOVERY_COOLDOWN &&
    (now.getTime() - previous.window_start.getTime() >= RECOVERY_WINDOW || previous.send_count < MAX_SENDS));
}
async function locked<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async tx => {
    // Same lock as the existing password and schedule APIs; prevent stale session races.
    await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(740031)");
    return fn(tx);
  });
}
async function issue(tx: Prisma.TransactionClient, member: string, purpose: "verify" | "reset", email: string, passwordVersion: number, now: Date) {
  const where = { member_purpose: { member, purpose } };
  const previous = await tx.recoveryChallenge.findUnique({ where });
  if (!recoverySendAllowed(previous, now)) return null;
  const secret = newRecoverySecret(purpose);
  const sameWindow = !!previous && now.getTime() - previous.window_start.getTime() < RECOVERY_WINDOW;
  const data = { email, secret_hash: digestRecoverySecret(secret), password_version: passwordVersion,
    issued_at: now, expires_at: new Date(now.getTime() + RECOVERY_TTL),
    window_start: sameWindow ? previous!.window_start : now, send_count: sameWindow ? previous!.send_count + 1 : 1, consumed: false };
  await tx.recoveryChallenge.upsert({ where, create: { member, purpose, ...data }, update: data });
  return secret;
}
type Sender = (mail: RecoveryMail) => Promise<void>;
export async function requestVerification(member: string, version: number, current: string, email: string, send: Sender = sendRecoveryMail) {
  const result = await locked(async tx => {
    const user = await tx.user.findUnique({ where: { name: member } });
    if (!user || user.password_version !== version || user.must_change_password || !passwordMatches(current, user.password_hash))
      return { status: 403, message: "Password saat ini tidak sesuai atau sesi perlu diperbarui." };
    const occupied = await tx.recoveryEmail.findUnique({ where: { email } });
    if (occupied && occupied.member !== member) return { status: 409, message: "Email ini tidak dapat didaftarkan. Gunakan email pribadi lain." };
    if (occupied?.member === member) return { status: 200, message: "Email ini sudah terverifikasi.", verified: true };
    const secret = await issue(tx, member, "verify", email, version, new Date());
    if (!secret) return { status: 429, message: "Terlalu banyak permintaan. Tunggu sebelum mengirim ulang kode." };
    return { status: 200, message: "Kode verifikasi telah diminta. Cek inbox atau spam.", secret };
  });
  if (result.secret) {
    try {
      await send({ email, subject: "Verifikasi email Jadwal Kamera",
        text: `Halo ${member},\n\nKode verifikasi email kamu: ${result.secret}\n\nMasukkan kode di menu Akun. Kode berlaku 15 menit. Abaikan jika kamu tidak memintanya.\n\nJadwal Kamera` });
    } catch { return { status: 503, message: "Email belum berhasil dikirim. Coba lagi nanti." }; }
  }
  return { status: result.status, message: result.message, verified: result.verified };
}
export async function verifyRecoveryEmail(member: string, version: number, code: string) {
  return locked(async tx => {
    const user = await tx.user.findUnique({ where: { name: member } });
    if (!user || user.must_change_password || user.password_version !== version) return { status: 403, message: "Silakan masuk kembali." };
    const where = { member_purpose: { member, purpose: "verify" } };
    const challenge = await tx.recoveryChallenge.findUnique({ where });
    if (!validRecoveryChallenge(challenge, code, version) || !challenge) return { status: 400, message: "Kode salah, kedaluwarsa, atau sudah dipakai. Minta kode baru." };
    const occupied = await tx.recoveryEmail.findUnique({ where: { email: challenge.email } });
    if (occupied && occupied.member !== member) return { status: 409, message: "Email ini tidak dapat didaftarkan. Gunakan email pribadi lain." };
    await tx.recoveryEmail.upsert({ where: { member }, create: { member, email: challenge.email, verified_at: new Date() },
      update: { email: challenge.email, verified_at: new Date() } });
    await tx.recoveryChallenge.update({ where, data: { consumed: true } });
    await tx.recoveryChallenge.updateMany({ where: { member, purpose: "reset" }, data: { consumed: true } });
    return { status: 200, message: "Email berhasil terverifikasi. Kamu sekarang bisa reset password sendiri." };
  });
}
export const FORGOT_MESSAGE = "Jika email sudah terverifikasi, password sementara akan dikirim ke inbox. Cek juga folder spam. Jika belum pernah mendaftarkan email, hubungi pengurus.";
export async function requestPasswordRecovery(email: string, send: Sender = sendRecoveryMail) {
  const target = await locked(async tx => {
    const registered = await tx.recoveryEmail.findUnique({ where: { email } });
    if (!registered) return null;
    const user = await tx.user.findUnique({ where: { name: registered.member } });
    if (!user?.password_hash) return null;
    const secret = await issue(tx, user.name, "reset", registered.email, user.password_version, new Date());
    return secret ? { member: user.name, email: registered.email, secret } : null;
  });
  if (target) {
    try {
      await send({ email: target.email, subject: "Password sementara Jadwal Kamera",
        text: `Halo ${target.member},\n\nUsername: ${target.member}\nPassword sementara: ${target.secret}\n\nMasuk di https://penjadwalan-five.vercel.app/ dengan password sementara dalam 15 menit. Setelah masuk, kamu wajib membuat password pribadi. Password lama tetap berlaku sampai password sementara dipakai.\n\nJika kamu tidak meminta reset, abaikan email ini. Jangan bagikan password ini kepada orang lain.\n\nJadwal Kamera` });
    } catch { /* same response for every address; no enumeration or secret logging */ }
  }
  return FORGOT_MESSAGE;
}
export async function consumeRecoveryPassword(member: string, secret: string) {
  // Only generated recovery credentials can reach this path; ordinary failed
  // logins don't query recovery data. A reset request alone never changes a password.
  if (!/^R![A-Za-z0-9_-]{24}$/.test(secret)) return null;
  return locked(async tx => {
    const user = await tx.user.findUnique({ where: { name: member } });
    if (!user?.password_hash) return null;
    const challenge = await tx.recoveryChallenge.findUnique({ where: { member_purpose: { member, purpose: "reset" } } });
    if (!validRecoveryChallenge(challenge, secret, user.password_version) || !challenge) return null;
    const registered = await tx.recoveryEmail.findUnique({ where: { member } });
    if (!registered || registered.email !== challenge.email) return null;
    const changed = await tx.user.updateMany({ where: { name: member, password_version: user.password_version },
      data: { password_hash: hashPassword(secret), must_change_password: true, password_version: { increment: 1 } } });
    if (changed.count !== 1) return null;
    await tx.recoveryChallenge.update({ where: { member_purpose: { member, purpose: "reset" } }, data: { consumed: true } });
    return { id: member, name: member, passwordVersion: user.password_version + 1 };
  });
}
