import { inputSchemas, scheduleInput } from "./validation";
import { prisma } from "@/lib/db";
import { postgresDB } from "./postgres";
import worker from "../../worker.js";
const json = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function dispatch(request: Request, member: string) {
  const path = new URL(request.url).pathname;
  // Auth.js owns all session creation and destruction. Legacy session cookies
  // never authenticate these routes.
  if (["/api/login", "/api/logout"].includes(path))
    return json("Gunakan login Auth.js.", 404);
  if (!["GET", "POST"].includes(request.method))
    return json("Method not allowed", 405);
  if (request.method === "POST") {
    if (!request.headers.get("content-type")?.includes("application/json"))
      return json("JSON required", 415);
    if (Number(request.headers.get("content-length") || 0) > 65536)
      return json("Payload too large", 413);
  }
  if (request.method === "POST") {
    const required = path.startsWith("/api/schedule/")
      ? ["approve", "reject"].includes(path.split("/").pop()!)
        ? "EVAN"
        : "EMEN"
      : path === "/api/generation-members"
        ? "EMEN"
        : ["/api/dues", "/api/cash"].includes(path)
          ? "BOWO"
          : null;
    if (required && member !== required)
      return json("Akun ini tidak diizinkan.", 403);
  }
  if (request.method === "POST") {
    try {
      const schema =
        inputSchemas[path] ||
        (path.startsWith("/api/schedule/") ? scheduleInput : null);
      if (!schema || !schema.safeParse(await request.clone().json()).success)
        return json("Input tidak valid.", 400);
    } catch {
      return json("JSON tidak valid.", 400);
    }
  }
  try {
    return await prisma.$transaction(
      async (tx) => {
        // Lock before business reads: generation, membership, leave and approval
        // cannot race each other. Existing revision checks remain authoritative.
        await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(740031)");
        if (!(await tx.user.findUnique({ where: { name: member } })))
          return json("Silakan login.", 401);
        return worker.fetch(request, {
          DB: postgresDB(tx),
          authenticatedMember: member,
          ASSETS: { fetch: async () => json("Not found", 404) },
        });
      },
      { maxWait: 30000, timeout: 30000 },
    );
  } catch (error) {
    if (String(error).includes("SCHEDULE_MONTH_LOCKED"))
      return Response.json(
        { error: "Jadwal Sudah Dibuat", code: "SCHEDULE_MONTH_LOCKED" },
        { status: 409 },
      );
    console.error(
      "API transaction failed",
      error instanceof Error ? error.name : "Unknown",
    );
    return json("Layanan database belum siap atau transaksi gagal.", 503);
  }
}
