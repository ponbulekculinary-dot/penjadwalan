import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { d1, migrate } from "./test-support.mjs";
import worker from "./worker.js";
import { slotsForMonth, canAssign } from "./scheduler.js";
import { assignmentFeedback, planAssignments } from "./assignment-plan.js";
function fixture() {
  const all = slotsForMonth("2027-04").filter((s) => s.date === "2027-04-04");
  return [
    ["Tamsir", "IR 1", "AGUS"],
    ["MOI", "IR 2", "ANDRE"],
    ["MOI", "IR 1", "DEDY"],
  ].map(([location, service, member]) => ({
    ...all.find(
      (s) =>
        s.location === location &&
        s.service === service &&
        s.role === "SWITCHER",
    ),
    member,
  }));
}
test("free draft editing retains conflict notes; acknowledged travel and atomic rearrangement; generator stays strict", () => {
  const slots = fixture(),
    snapshot = structuredClone(slots),
    changes = [{ index: 0, member: "ANDRE" }];
  assert.equal(
    canAssign(
      "ANDRE",
      slots[0],
      slots.filter((_, i) => i !== 0),
      [],
    ),
    false,
  );
  const unfinished = planAssignments(slots, changes);
  assert.equal(assignmentFeedback(unfinished).warnings[0].acknowledged, false);
  assert.throws(
    () =>
      planAssignments(slots, changes, [], {
        acknowledgeTravel: true,
        actor: "EMEN",
      }),
    /catatan/,
  );
  const next = planAssignments(slots, changes, [], {
    acknowledgeTravel: true,
    note: "Andre siap backup Agus; perpindahan sudah diatur",
    actor: "EMEN",
  });
  assert.deepEqual(slots, snapshot);
  assert.equal(assignmentFeedback(next).warnings.length, 1);
  assert.equal(assignmentFeedback(next).warnings[0].acknowledged, true);
  assert.equal(next[0].travelExceptions[0].actor, "EMEN");
  // Replacing the old task removes the tight leg and stale exception metadata.
  const reassigned = planAssignments(next, [{ index: 1, member: "AGUS" }]);
  assert.equal(assignmentFeedback(reassigned).warnings.length, 0);
  assert.ok(reassigned.every((s) => s.travelExceptions.length === 0));
  assert.ok(
    assignmentFeedback(
      planAssignments(slots, [{ index: 0, member: "BOWO" }]),
    ).hard.some((x) => x.message.includes("Role")),
  );
  const off = [{ member: "ANDRE", kind: "day", day: "2027-04-04" }];
  assert.ok(
    assignmentFeedback(planAssignments(slots, changes, off), off).hard.some(
      (x) => x.message.includes("Izin"),
    ),
  );
  assert.ok(
    assignmentFeedback(
      planAssignments(slots, [{ index: 0, member: "DEDY" }]),
    ).hard.some((x) => x.message.includes("bertabrakan")),
  );
  // Dedy moves into Agus's slot while Agus takes Dedy's overlapping old slot atomically.
  const moved = planAssignments(slots, [
    { index: 0, member: "DEDY" },
    { index: 2, member: "AGUS" },
  ]);
  assert.deepEqual(
    moved.map((s) => s.member),
    ["DEDY", "ANDRE", "AGUS"],
  );
  assert.equal(assignmentFeedback(moved).hard.length, 0);
  assert.throws(
    () => planAssignments(slots, [changes[0], changes[0]]),
    /valid/,
  );
});
export async function assignmentPlanScenario(call, db) {
  const month = "2027-04",
    slots = fixture();
  await db
    .prepare(
      "INSERT INTO schedules(month,draft_json,status,revision,updated_by,action) VALUES (?,?,'draft',1,'EMEN','generate')",
    )
    .bind(month, JSON.stringify(slots))
    .run();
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
  const changes = [{ index: 0, member: "ANDRE" }];
  for (const name of ["AYU", "BOWO", "ANDRE"])
    assert.equal((await act(name, "plan", { changes })).status, 403);
  assert.equal(
    (await act("EMEN", "plan", { changes: [{ index: 0, member: "DEDY" }] }))
      .status,
    200,
    "overlapping member may be saved in draft",
  );
  assert.equal(
    (await act("EMEN", "submit")).status,
    409,
    "unresolved overlap cannot be finalized",
  );
  assert.equal((await act("EMEN", "plan", { changes })).status, 200);
  assert.equal(
    (await act("EMEN", "submit")).status,
    409,
    "unacknowledged tight travel needs review before final",
  );
  assert.equal(
    (
      await act("EMEN", "plan", {
        changes,
        acknowledgeTravel: true,
        note: "Backup Agus; perpindahan Andre sudah dikonfirmasi",
      })
    ).status,
    200,
  );
  let s = await get();
  assert.equal(s.travelWarnings.length, 1);
  assert.equal(s.issues.length, 0);
  assert.ok(s.history.some((x) => x.actor === "EMEN" && x.action === "plan"));
  assert.ok(
    s.history.some((x) =>
      x.changes.some(
        (c) => c.before?.member === "DEDY" && c.after?.member === "ANDRE",
      ),
    ),
  );
  assert.deepEqual(
    s.reviewBaseline.map((x) => x.member),
    ["AGUS", "ANDRE", "DEDY"],
  );
  assert.equal((await get("AYU")).reviewBaseline, undefined);
  assert.equal((await act("EMEN", "submit")).status, 200);
  assert.equal(
    (await act("EVAN", "approve")).status,
    200,
    "acknowledged tight travel publishes unchanged",
  );
  const firstPublished = (await get()).published;
  assert.equal((await act("EMEN", "revise")).status, 200);
  assert.equal((await act("EMEN", "submit")).status, 200);
  const stale = await get();
  assert.equal(
    (await act("EVAN", "plan", { changes: [{ index: 1, member: "AGUS" }] }))
      .status,
    200,
  );
  assert.equal((await get()).status, "pending");
  assert.deepEqual((await get()).published, firstPublished);
  assert.equal((await act("EVAN", "approve", {}, stale)).status, 409);
  assert.equal((await act("EVAN", "approve")).status, 200);
  const official = (await get()).published;
  assert.deepEqual(
    official.map((s) => s.member),
    ["ANDRE", "AGUS", "DEDY"],
  );
  assert.equal((await act("EMEN", "plan", { changes })).status, 409);
  assert.equal((await get("AYU")).travelWarnings, undefined);
}
if (process.env.FRAME_SERVICE_RULES_POSTGRES !== "yes")
  test("plan API guards roles/revisions, audits acknowledgements and preserves approval isolation", async () => {
    const sqlite = new DatabaseSync(":memory:");
    migrate(sqlite);
    const db = d1(sqlite);
    try {
      await assignmentPlanScenario(async (member, path, data) => {
        const r = await worker.fetch(
          new Request("http://localhost/api/" + path, {
            method: data === undefined ? "GET" : "POST",
            headers: { "Content-Type": "application/json" },
            body: data === undefined ? undefined : JSON.stringify(data),
          }),
          { DB: db, authenticatedMember: member },
        );
        return { status: r.status, body: await r.json() };
      }, db);
    } finally {
      sqlite.close();
    }
  });
