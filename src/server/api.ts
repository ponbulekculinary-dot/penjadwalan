import { scheduleActorAllowed } from "../../schedule-flow.js";
import { sundays, SERVICE_RULES } from "@/lib/scheduler";
import { inputSchemas, scheduleInput } from "./validation";
import { prisma } from "@/lib/db";
import { postgresDB } from "./postgres";
import worker from "../../worker.js";
import { hashPassword, passwordMatches } from "@/lib/password";
const json = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function dispatch(
  request: Request,
  member: string,
  passwordVersion?: number,
) {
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
  if (
    member === "YUSIFA" &&
    ![
      "/api/schedule",
      "/api/schedule-overview",
      "/api/schedule/approve_final",
      "/api/schedule/reject_final",
      "/api/password",
    ].includes(path)
  )
    return json("Akun Yusifa hanya memiliki akses final approval.", 403);
  if (
    request.method === "POST" &&
    path.startsWith("/api/schedule/") &&
    !scheduleActorAllowed(member, path.split("/").pop())
  )
    return json("Akun ini tidak diizinkan.", 403);
  if (request.method === "POST") {
    const required =
      path === "/api/generation-members"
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
        const account = await tx.user.findUnique({ where: { name: member } });
        if (
          !account ||
          (passwordVersion !== undefined &&
            account.password_version !== passwordVersion)
        )
          return json("Silakan login.", 401);
        if (account.must_change_password && path !== "/api/password")
          return Response.json(
            {
              error: "Ganti password awal sebelum membuka menu lainnya.",
              code: "PASSWORD_CHANGE_REQUIRED",
            },
            { status: 403 },
          );
        if (path === "/api/password" && request.method === "POST") {
          const { current, next } = await request.json();
          if (!passwordMatches(current, account.password_hash))
            return json("Password saat ini tidak sesuai.", 400);
          if (next === current || next === "Password123")
            return json(
              "Password baru harus berbeda dan minimal 8 karakter.",
              400,
            );
          await tx.user.update({
            where: { name: member },
            data: {
              password_hash: hashPassword(next),
              must_change_password: false,
              password_version: { increment: 1 },
            },
          });
          return Response.json({ ok: true, signInAgain: true });
        }
        if (
          path === "/api/availability-submission" &&
          request.method === "POST"
        ) {
          const value = await request.json();
          if (value.kind === "weekly") {
            const dates = value.rules.map((r: any) => r.date);
            if (
              new Set(dates).size !== dates.length ||
              dates.some((d: string) => !sundays(value.month).includes(d)) ||
              value.rules.some((r: any) =>
                r.mode === "off"
                  ? r.services.length !== 0
                  : !r.services.length ||
                    new Set(
                      r.services.map((s: any) => s.location + "|" + s.service),
                    ).size !== r.services.length ||
                    r.services.some(
                      (s: any) =>
                        !SERVICE_RULES.some(
                          (x) =>
                            x.location === s.location &&
                            x.service === s.service,
                        ),
                    ),
              )
            )
              return json("Pilihan Minggu atau sesi ibadah tidak valid.", 400);
          }
          const calls =
            value.kind === "month_off"
              ? [{ path: "availability", body: value }]
              : value.rules.map((rule: any) =>
                  rule.mode === "off"
                    ? {
                        path: "leave-dates",
                        body: { dates: [rule.date], note: value.note },
                      }
                    : {
                        path: "service-rules",
                        body: {
                          period: "week",
                          intent: "only",
                          dates: [rule.date],
                          services: rule.services,
                          note: value.note,
                        },
                      },
                );
          for (const call of calls) {
            const response = await worker.fetch(
              new Request(new URL("/api/" + call.path, request.url), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(call.body),
              }),
              {
                DB: postgresDB(tx),
                authenticatedMember: member,
                ASSETS: { fetch: async () => json("Not found", 404) },
              },
            );
            // Throwing exits the transaction: a later validation failure must roll back earlier weeks.
            if (!response.ok) throw response;
          }
          return Response.json({ ok: true }, { status: 201 });
        }
        return worker.fetch(request, {
          DB: postgresDB(tx),
          authenticatedMember: member,
          ASSETS: { fetch: async () => json("Not found", 404) },
        });
      },
      { maxWait: 30000, timeout: 30000 },
    );
  } catch (error) {
    if (error instanceof Response) return error;
    if (String(error).includes("SCHEDULE_FINAL_LOCKED"))
      return Response.json(
        {
          error: "Jadwal sudah final dan dikunci.",
          code: "SCHEDULE_FINAL_LOCKED",
        },
        { status: 409 },
      );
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
