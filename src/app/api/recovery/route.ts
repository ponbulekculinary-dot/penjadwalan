import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { recoveryMailConfigured } from "@/lib/recovery-mail";
import { normalizeRecoveryEmail, requestVerification, verifyRecoveryEmail, requestPasswordRecovery } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const email = z.string().trim().max(254).email().transform(normalizeRecoveryEmail);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("forgot"), email }),
  z.object({ action: z.literal("register"), email, current: z.string().min(1).max(256) }),
  z.object({ action: z.literal("verify"), code: z.string().trim().regex(/^[A-Za-z0-9_-]{24}$/) }),
]);
function result(status: number, message: string) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return result(401, "Silakan login.");
  const registered = await prisma.recoveryEmail.findUnique({ where: { member: session.user.id } });
  return Response.json({ enabled: recoveryMailConfigured(), email: registered?.email ?? null }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(process.env.AUTH_URL || request.url).origin) return result(403, "Origin tidak valid.");
  if (!request.headers.get("content-type")?.includes("application/json") || Number(request.headers.get("content-length") || 0) > 4096) return result(400, "Input tidak valid.");
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return result(400, "Periksa email atau kode yang kamu masukkan.");
  if (!recoveryMailConfigured()) return result(503, "Pengiriman email belum tersedia. Hubungi pengurus untuk bantuan reset.");
  const data = parsed.data;
  try {
    if (data.action === "forgot") return result(200, await requestPasswordRecovery(data.email));
    const session = await auth();
    if (!session?.user?.id) return result(401, "Silakan login.");
    const version = (session as unknown as { passwordVersion?: number }).passwordVersion;
    if (typeof version !== "number") return result(401, "Silakan masuk kembali.");
    const response = data.action === "register"
      ? await requestVerification(session.user.id, version, data.current, data.email)
      : await verifyRecoveryEmail(session.user.id, version, data.code);
    return Response.json(response, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch { return result(503, "Layanan sedang tidak tersedia. Coba lagi nanti."); }
}
