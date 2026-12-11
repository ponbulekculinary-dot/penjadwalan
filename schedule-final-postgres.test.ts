import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatch } from "./src/server/api";
import { prisma } from "./src/lib/db";
import { passwordMatches } from "./src/lib/password";
import { swapAssignments } from "./schedule-view.js";
import { generate, MEMBER_ROLES } from "./scheduler.js";
if (
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL || "").hostname,
  )
)
  throw Error("Local isolated database only");
test("two-stage approval, mandatory reasons, Evan/Emen revision loop, Yusifa role and final immutability", async () => {
  const call = async (member: string, path: string, data?: unknown) => {
    const r = await dispatch(
      new Request("http://localhost/api/" + path, {
        method: data === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json" },
        body: data === undefined ? undefined : JSON.stringify(data),
      }),
      member,
    );
    return { status: r.status, body: await r.json() };
  };
  const month = "2031-01";
  const get = async (member = "EMEN") =>
    (await call(member, "schedule?month=" + month)).body;
  const act = async (
    member: string,
    action: string,
    data: any = {},
    snapshot?: any,
  ) => {
    const s = snapshot || (await get());
    return call(member, "schedule/" + action, {
      month,
      revision: s.revision,
      availabilityRevision: s.availabilityRevision,
      ...data,
    });
  };
  try {
    const y = await prisma.user.findUniqueOrThrow({
      where: { name: "YUSIFA" },
    });
    assert.equal(y.must_change_password, true);
    assert.equal(y.schedule_active, 0);
    assert.equal(passwordMatches("Password123", y.password_hash), true);
    assert.equal((MEMBER_ROLES as any).YUSIFA, undefined);
    assert.equal(
      (await call("YUSIFA", "schedule?month=" + month)).status,
      403,
      "password gate before business access",
    );
    await prisma.user.updateMany({
      where: { name: { in: ["EMEN", "EVAN", "YUSIFA"] } },
      data: { must_change_password: false },
    });
    for (const path of [
      "dues",
      "state",
      "generation-members",
      "availability-locks",
    ])
      assert.equal((await call("YUSIFA", path)).status, 403, path);
    assert.equal(
      (
        await call("YUSIFA", "availability-submission", {
          kind: "month_off",
          month,
          note: "",
        })
      ).status,
      403,
    );
    assert.equal((await act("YUSIFA", "generate")).status, 403);
    assert.equal((await act("EMEN", "generate")).status, 200);
    assert.equal((await get()).status, "draft");
    assert.equal((await act("EMEN", "submit")).status, 200);
    assert.equal((await get()).status, "pending");
    assert.equal((await act("YUSIFA", "approve_final")).status, 409);
    assert.equal((await act("EVAN", "reject", { note: "  " })).status, 400);
    assert.equal(
      (await act("EVAN", "reject", { note: "Periksa pemerataan" })).status,
      200,
    );
    assert.equal((await get()).history[0].note, "Periksa pemerataan");
    assert.equal((await act("EMEN", "submit")).status, 200);
    let s = await get();
    let pair: any;
    outer: for (let a = 0; a < s.draft.length; a++)
      for (let b = a + 1; b < s.draft.length; b++) {
        try {
          swapAssignments(s.draft, a, b, s.availability);
          pair = { index: a, targetIndex: b };
          break outer;
        } catch {}
      }
    assert.ok(pair);
    assert.equal((await act("EVAN", "swap", pair)).status, 200);
    assert.equal((await get()).requiresEmenReview, true);
    assert.equal(
      (await act("EVAN", "approve")).status,
      409,
      "Evan changes must return to Emen",
    );
    assert.equal(
      (await act("EVAN", "send_revision", { note: "" })).status,
      400,
    );
    assert.equal(
      (
        await act("EVAN", "send_revision", {
          note: "Tukar petugas agar merata; mohon Emen cek",
        })
      ).status,
      200,
    );
    assert.equal((await get()).status, "evan_revision");
    assert.equal((await act("EMEN", "accept_revision")).status, 200);
    assert.equal(
      (await get()).status,
      "pending",
      "Emen agreement returns to Evan, never publishes",
    );
    assert.equal((await get()).published, null);
    assert.equal((await act("EVAN", "approve")).status, 200);
    s = await get();
    assert.equal(s.status, "pending_final");
    assert.equal(s.published, null);
    assert.equal((await get("AYU")).published, null);
    assert.equal((await get("YUSIFA")).draft.length, s.draft.length);
    assert.equal((await get("YUSIFA")).totals, null);
    assert.equal(
      (await act("EMEN", "plan", { changes: [{ index: 0, member: null }] }))
        .status,
      409,
    );
    assert.equal(
      (await act("YUSIFA", "plan", { changes: [{ index: 0, member: null }] }))
        .status,
      403,
    );
    assert.equal((await act("EMEN", "approve_final")).status, 403);
    assert.equal(
      (await act("YUSIFA", "reject_final", { note: "" })).status,
      400,
    );
    const stale = s;
    assert.equal(
      (
        await act("YUSIFA", "reject_final", {
          note: "Atur ulang distribusi minggu ketiga",
        })
      ).status,
      200,
    );
    assert.equal((await get()).status, "draft");
    assert.equal(
      (await get()).history[0].note,
      "Atur ulang distribusi minggu ketiga",
    );
    assert.equal((await act("YUSIFA", "approve_final", {}, stale)).status, 409);
    assert.equal((await act("EMEN", "submit")).status, 200);
    assert.equal(
      (await act("YUSIFA", "approve_final")).status,
      409,
      "Yusifa cannot skip new Evan review after rejection",
    );
    assert.equal((await act("EVAN", "approve")).status, 200);
    assert.equal((await act("YUSIFA", "approve_final")).status, 200);
    const final = await get();
    assert.equal(final.status, "published");
    assert.ok((await get("AYU")).published.length > 0);
    const record = await prisma.schedule.findUniqueOrThrow({
      where: { month },
    });
    assert.equal(record.approved_by, "YUSIFA");
    for (const a of ["generate", "revise", "assign", "submit"])
      assert.equal((await act("EMEN", a)).status, 409, a);
    assert.equal(
      (await act("YUSIFA", "reject_final", { note: "Late" })).status,
      409,
    );
    await assert.rejects(
      prisma.$executeRawUnsafe(
        "UPDATE schedules SET status='draft' WHERE month=$1",
        month,
      ),
      /SCHEDULE_FINAL_LOCKED/,
    );
    await assert.rejects(
      prisma.$executeRawUnsafe("DELETE FROM schedules WHERE month=$1", month),
      /SCHEDULE_FINAL_LOCKED/,
    );
    assert.deepEqual((await get()).history, final.history);
    for (const [m, expected] of [
      ["2030-12", 409],
      ["2031-02", 200],
    ] as const) {
      const snap = (await call("EMEN", "schedule?month=" + m)).body;
      assert.equal(
        (
          await call("EMEN", "schedule/generate", {
            month: m,
            revision: snap.revision,
            availabilityRevision: snap.availabilityRevision,
          })
        ).status,
        expected,
      );
    }
    const overview = (await call("YUSIFA", "schedule-overview")).body;
    assert.equal(overview.latestFinalMonth, month);
    const legacyMonth = "2031-03";
    await prisma.schedule.create({
      data: {
        month: legacyMonth,
        status: "pending",
        revision: 1,
        updated_by: "EVAN",
        action: "plan",
        draft_json: JSON.stringify(generate(legacyMonth, [], []).slots),
        evan_revision_pending: 0,
      },
    });
    const legacy = (await call("EVAN", "schedule?month=" + legacyMonth)).body;
    assert.equal(
      legacy.requiresEmenReview,
      true,
      "predeployment Evan edits are inferred from audit history",
    );
    assert.equal(
      (
        await call("EVAN", "schedule/approve", {
          month: legacyMonth,
          revision: legacy.revision,
          availabilityRevision: legacy.availabilityRevision,
        })
      ).status,
      409,
    );
  } finally {
    await prisma.$disconnect();
  }
});
