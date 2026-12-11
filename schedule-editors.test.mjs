import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.js";
import { d1, migrate } from "./test-support.mjs";
import { swapAssignments, rotateAssignments } from "./schedule-view.js";

export async function scheduleEditorsScenario(call) {
  const month = "2027-12";
  const get = async (member = "EMEN") =>
    (await call(member, "schedule?month=" + month)).body;
  const act = async (member, action, extra = {}, snapshot) => {
    const s = snapshot || (await get());
    return call(member, "schedule/" + action, {
      month,
      revision: s.revision,
      availabilityRevision: s.availabilityRevision,
      ...extra,
    });
  };
  // The concrete OFF cases requested by members, including separated weeks.
  for (const [member, dates] of [
    ["AYU", ["2027-12-05", "2027-12-26"]],
    ["EVAN", ["2027-12-19", "2027-12-26"]],
  ])
    assert.equal((await call(member, "leave-dates", { dates })).status, 201);
  assert.equal(
    (await call("EMEN", "availability", { kind: "month_off", month })).status,
    201,
  );
  assert.equal((await act("EMEN", "generate")).status, 200);
  let s = await get();
  assert.ok(
    s.draft.some((x) => x.member === "AYU"),
    "AYU still serves other Sundays",
  );
  assert.ok(s.draft.every((x) => x.member !== "EMEN"));
  assert.ok(
    s.draft.every(
      (x) =>
        x.member !== "AYU" || !["2027-12-05", "2027-12-26"].includes(x.date),
    ),
  );
  assert.ok(
    s.draft.every(
      (x) =>
        x.member !== "EVAN" || !["2027-12-19", "2027-12-26"].includes(x.date),
    ),
  );
  assert.ok((await get("EVAN")).candidates.length);
  const findSwap = () => {
    for (let a = 0; a < s.draft.length; a++)
      for (let b = a + 1; b < s.draft.length; b++)
        try {
          swapAssignments(s.draft, a, b, s.availability);
          return { index: a, targetIndex: b };
        } catch {}
    throw Error("No valid swap");
  };
  for (const member of ["AYU", "BOWO"])
    for (const action of ["assign", "swap", "rotate"])
      assert.equal((await act(member, action)).status, 403);
  assert.equal(
    (await act("EVAN", "assign", { index: 0, member: s.draft[0].member }))
      .status,
    200,
  );
  assert.equal(
    (await act("EMEN", "assign", { index: 0, member: "EMEN" })).status,
    409,
    "OFF constraints remain enforced",
  );
  assert.equal((await act("EVAN", "swap", findSwap())).status, 200);
  assert.equal((await act("EVAN", "submit")).status, 403);
  assert.equal((await act("EMEN", "submit")).status, 200);
  const stale = await get();
  s = stale;
  assert.equal((await act("EMEN", "swap", findSwap())).status, 200);
  assert.equal(
    (await get()).status,
    "pending",
    "editing pending keeps review pending",
  );
  assert.equal(
    (await act("EVAN", "approve", {}, stale)).status,
    409,
    "stale review cannot publish",
  );
  s = await get();
  assert.equal((await act("EVAN", "swap", findSwap())).status, 200);
  assert.equal((await get("AYU")).draft, null);
  assert.equal((await get("AYU")).published, null);
  s = await get();
  let indices;
  outer: for (let a = 0; a < s.draft.length; a++)
    for (let b = a + 1; b < s.draft.length; b++)
      for (let c = b + 1; c < s.draft.length; c++)
        try {
          rotateAssignments(s.draft, [a, b, c], s.availability);
          indices = [a, b, c];
          break outer;
        } catch {}
  assert.ok(indices);
  assert.equal((await act("EVAN", "rotate", { indices })).status, 200);
  assert.ok((await get()).history.some(x=>x.actor === "EVAN" && x.action === "rotate"));
  assert.equal((await act("EVAN", "send_revision", {note:"Periksa perubahan swap dan rotasi"})).status,200);
  assert.equal((await act("EMEN", "accept_revision")).status,200);
  assert.equal((await act("EVAN", "approve")).status, 200);
  assert.equal((await act("YUSIFA", "approve_final")).status,200);
  const official = (await get()).published;
  for (const member of ["EMEN", "EVAN"])
    assert.equal(
      (await act(member, "assign", { index: 0, member: null })).status,
      409,
    );
  assert.equal((await act("EMEN", "revise")).status, 409);
  assert.equal((await act("EMEN", "generate")).status, 409);
  assert.deepEqual((await get()).published, official);
  assert.equal(
    (
      await call("AYU", "exchanges", {
        date: "2027-12-05",
        note: "Legacy request",
      })
    ).status,
    410,
  );
  assert.ok(
    (await call("AYU", "availability-locks")).body.lockedMonths.includes(month),
  );
}
if (process.env.FRAME_SERVICE_RULES_POSTGRES !== "yes")
  test("OFF examples and both schedule editors: permissions, pending edits, stale approval, audit and official isolation", async () => {
    const sqlite = new DatabaseSync(":memory:");
    migrate(sqlite);
    try {
      await scheduleEditorsScenario(async (member, path, data) => {
        const r = await worker.fetch(
          new Request("http://localhost/api/" + path, {
            method: data === undefined ? "GET" : "POST",
            headers: { "Content-Type": "application/json" },
            body: data === undefined ? undefined : JSON.stringify(data),
          }),
          { DB: d1(sqlite), authenticatedMember: member },
        );
        return { status: r.status, body: await r.json() };
      });
    } finally {
      sqlite.close();
    }
  });
