import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatch } from "./src/server/api";
import { generate } from "./src/lib/scheduler";
import { prisma } from "./src/lib/db";
if (
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL || "").hostname,
  )
)
  throw Error("Isolated local database only");
test("approval status, audit versions and final lock protect the entire schedule lifecycle", async () => {
  const call = (member: string, path: string, data?: unknown) =>
    dispatch(
      new Request("http://localhost/api/" + path, {
        method: data === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json" },
        body: data === undefined ? undefined : JSON.stringify(data),
      }),
      member,
    );
  const month = "2031-01";
  const get = async () =>
    (await call("EMEN", "schedule?month=" + month)).json();
  const act = async (member: string, action: string, extra: unknown = {}) => {
    const s = await get();
    return call(member, "schedule/" + action, {
      month,
      revision: s.revision,
      availabilityRevision: s.availabilityRevision,
      ...(extra as object),
    });
  };
  try {
    await prisma.user.updateMany({
      where: { name: { in: ["EMEN", "EVAN"] } },
      data: { must_change_password: false },
    });
    assert.equal((await call("AYU", "schedule-overview")).status, 403);
    assert.equal((await act("EMEN", "generate")).status, 200);
    assert.equal((await get()).status, "draft");
    assert.equal((await act("EMEN", "submit")).status, 200);
    let overview = await (await call("EMEN", "schedule-overview")).json();
    let row = overview.records.find((x: any) => x.month === month);
    assert.equal(row.status, "pending");
    assert.ok(row.submitted_at);
    assert.equal(row.revision, 2);
    assert.equal(
      (await act("EVAN", "reject", { note: "Cek pemerataan" })).status,
      200,
    );
    assert.equal((await get()).status, "draft");
    overview = await (await call("EMEN", "schedule-overview")).json();
    row = overview.records.find((x: any) => x.month === month);
    assert.equal(row.action, "reject");
    assert.equal(row.approval_note, "Cek pemerataan");
    assert.equal((await act("EMEN", "submit")).status, 200);
    assert.equal((await act("EVAN", "approve")).status, 200);
    const final = await get();
    const history = final.history;
    assert.equal(final.status, "published");
    assert.equal(final.revision, 5);
    assert.deepEqual(
      history.map((h: any) => h.status),
      ["published", "pending", "draft", "pending", "draft"],
    );
    overview = await (await call("EVAN", "schedule-overview")).json();
    row = overview.records.find((x: any) => x.month === month);
    assert.equal(row.approved_by, "EVAN");
    assert.ok(row.published_at);
    assert.equal(overview.latestFinalMonth, month);
    for (const action of [
      "generate",
      "revise",
      "assign",
      "plan",
      "swap",
      "rotate",
      "submit",
    ])
      assert.equal(
        (
          await act("EMEN", action, {
            index: 0,
            member: null,
            changes: [{ index: 0, member: null }],
          })
        ).status,
        409,
        action,
      );
    for (const action of ["approve", "reject", "assign"])
      assert.equal(
        (await act("EVAN", action, { index: 0, member: null, note: "No" }))
          .status,
        409,
        action,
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
    const unchanged = await get();
    assert.deepEqual(unchanged.published, final.published);
    assert.deepEqual(unchanged.history, history);
    for (const [other, expected] of [
      ["2030-12", 409],
      ["2031-02", 200],
    ] as const) {
      const s = await (await call("EMEN", "schedule?month=" + other)).json();
      assert.equal(
        (
          await call("EMEN", "schedule/generate", {
            month: other,
            revision: s.revision,
            availabilityRevision: s.availabilityRevision,
          })
        ).status,
        expected,
      );
    }
    // A revision opened before final locks existed can retain an older official snapshot.
    const legacyMonth = "2031-03";
    const draft = generate(legacyMonth, [], []).slots;
    await prisma.schedule.create({
      data: {
        month: legacyMonth,
        status: "pending",
        revision: 2,
        updated_by: "EMEN",
        action: "submit",
        draft_json: JSON.stringify(draft),
        published_json: JSON.stringify(draft),
      },
    });
    let legacy = await (
      await call("EVAN", "schedule?month=" + legacyMonth)
    ).json();
    assert.equal(
      (
        await call("EVAN", "schedule/approve", {
          month: legacyMonth,
          revision: legacy.revision,
          availabilityRevision: legacy.availabilityRevision,
        })
      ).status,
      200,
      "existing pending revision may finish approval",
    );
    legacy = await (await call("EVAN", "schedule?month=" + legacyMonth)).json();
    assert.equal(legacy.status, "published");
    assert.equal(
      (
        await call("EMEN", "schedule/generate", {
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
