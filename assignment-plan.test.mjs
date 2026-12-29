import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { d1, migrate } from "./test-support.mjs";
import worker from "./worker.js";
import { slotsForMonth, canAssign } from "./scheduler.js";
import { assignmentFeedback, planAssignments } from "./assignment-plan.js";
import { scheduleView, replacementSuggestions } from "./schedule-view.js";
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
test("manual same-session swaps and multiple role replacements stay atomic in a draft", () => {
  const crew = slotsForMonth("2027-04")
    .filter((s) => s.date === "2027-04-04" && s.location === "Tamsir" && s.service === "IR 2")
    .map((s) => ({
      ...s,
      member: { SWITCHER: "DEDY", "CAMERA 1": "BILLY", "JIMMY JIB": "EVAN" }[s.role],
    }));
  const switcher = crew.findIndex((s) => s.role === "SWITCHER");
  const jimmy = crew.findIndex((s) => s.role === "JIMMY JIB");
  const camera = crew.findIndex((s) => s.role === "CAMERA 1");
  const snapshot = structuredClone(crew);
  const swapped = planAssignments(crew, [
    { index: switcher, member: "EVAN" },
    { index: jimmy, member: "DEDY" },
    { index: camera, member: "MELVERN" },
  ]);
  assert.equal(swapped[switcher].member, "EVAN");
  assert.equal(swapped[jimmy].member, "DEDY");
  assert.equal(swapped[camera].member, "MELVERN");
  assert.equal(assignmentFeedback(swapped).hard.length, 0);
  const single = planAssignments(swapped, [{ index: switcher, member: "BOWO" }]);
  assert.equal(single[switcher].member, "BOWO");
  assert.equal(single[jimmy].member, "DEDY");
  assert.equal(single[camera].member, "MELVERN");
  assert.ok(assignmentFeedback(single).hard.some((issue) => issue.index === switcher));
  assert.deepEqual(crew, snapshot);
});
test("session-scoped edits cannot change a different service, location or date", () => {
  const all = slotsForMonth("2027-04");
  const slots = [
    { ...all.find((s) => s.date === "2027-04-04" && s.location === "Tamsir" && s.service === "IR 1" && s.role === "CAMERA 3"), member: "DEMAS" },
    { ...all.find((s) => s.date === "2027-04-04" && s.location === "Tamsir" && s.service === "IR 2" && s.role === "JIMMY JIB"), member: "DEMAS" },
    { ...all.find((s) => s.date === "2027-04-04" && s.location === "Tamsir" && s.service === "IR 2" && s.role === "CAMERA 1"), member: "BILLY" },
    { ...all.find((s) => s.date === "2027-04-04" && s.location === "MOI" && s.service === "IR 2" && s.role === "CAMERA 1"), member: "AYU" },
    { ...all.find((s) => s.date === "2027-04-11" && s.location === "Tamsir" && s.service === "IR 2" && s.role === "JIMMY JIB"), member: "DEMAS" },
  ];
  const scope = { date: "2027-04-04", location: "Tamsir", service: "IR 2" };
  const snapshot = structuredClone(slots);
  for (const i of [0, 3, 4]) {
    assert.throws(
      () => planAssignments(slots, [{ index: 1, member: "OWEN" }, { index: i, member: "DEMAS" }], [], { scope }),
      /sesi lain/,
    );
  }
  const next = planAssignments(slots, [
    { index: 1, member: "OWEN" },
    { index: 2, member: "MELVERN" },
  ], [], { scope });
  assert.deepEqual(next.map(s => s.member), ["DEMAS", "OWEN", "MELVERN", "AYU", "DEMAS"]);
  assert.deepEqual(slots, snapshot);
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
  const initial = await get();
  const scoped = { date: slots[0].date, location: slots[0].location, service: slots[0].service };
  const rejected = await act("EMEN", "plan", {
    changes: [{ index: 0, member: "ANDRE" }, { index: 1, member: "DEMAS" }],
    scope: scoped,
  });
  assert.equal(rejected.status, 409);
  assert.equal((await get()).revision, initial.revision);
  assert.deepEqual((await get()).draft, initial.draft);
  for (const name of ["AYU", "BOWO", "ANDRE"])
    assert.equal((await act(name, "plan", { changes })).status, 403);
  assert.equal(
    (await act("EMEN", "plan", { changes: [{ index: 0, member: "DEDY" }] }))
      .status,
    200,
    "overlapping member may be saved in draft",
  );
  const beforeSuggestion = await get();
  assert.ok(beforeSuggestion.issues.find(x=>x.index===0).suggestions.some(x=>x.name==="BILLY"));
  await db.prepare("UPDATE users SET schedule_active=0 WHERE name='BILLY'").run();
  const disabledSuggestion = await get();
  assert.ok(!disabledSuggestion.issues.find(x=>x.index===0).suggestions.some(x=>x.name==="BILLY"));
  assert.deepEqual(disabledSuggestion.draft,beforeSuggestion.draft);
  assert.equal(disabledSuggestion.revision,beforeSuggestion.revision);
  await db.prepare("UPDATE users SET schedule_active=1 WHERE name='BILLY'").run();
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
  assert.equal((await get()).published,null);
  assert.equal((await act("YUSIFA", "approve_final")).status,200);
  const firstPublished = (await get()).published;
  assert.equal((await act("EMEN", "revise")).status, 409);
  assert.equal((await act("EMEN", "generate")).status, 409);
  assert.deepEqual((await get()).published, firstPublished);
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

test("review issues explain the exact restrictions without changing a draft", () => {
  const slot = {
    ...slotsForMonth("2027-04").find(s => s.date === "2027-04-04" && s.location === "MOI" && s.service === "IR 3" && s.role === "CAMERA 2"),
    member: "ANDRE",
  };
  const draft = [slot];
  const before = structuredClone(draft);
  const availability = [{ member: "ANDRE", kind: "day_services", day: "2027-04-04", services_json: JSON.stringify([{location:"Tamsir",service:"IR 1"},{location:"MOI",service:"IR 2"}]) }];
  const view = scheduleView({draft,status:"draft",revision:7}, "EMEN", availability);
  assert.deepEqual(view.issues.map(({suggestions,...issue})=>issue), [{index:0,reason:"Izin atau batasan ketersediaan",detail:"Pada tanggal ini, anggota hanya memilih: Tamsir IR 1, MOI IR 2."}]);
  assert.equal(view.draft[view.issues[0].index].member, "ANDRE");
  assert.deepEqual(draft,before);
  for (const [entry, expected] of [
    [{kind:"day",day:slot.date}, "izin pada tanggal ini"],
    [{kind:"month_off",month:"2027-04"}, "tidak tersedia sepanjang bulan ini"],
    [{kind:"month_morning",month:"2027-04",location:"Tamsir"}, "hanya tersedia di IR 1 dan IR 2"],
    [{kind:"month_services",month:"2027-04",services:[{location:"MOI",service:"IR 2"}]}, "MOI IR 2"],
  ]) {
    const other = scheduleView({draft}, "EMEN", [{member:"ANDRE",...entry}]);
    assert.ok(other.issues[0].detail.includes(expected));
  }
  const overlap = scheduleView({draft:[slot,{...slot,location:"Tamsir",service:"IR 3",role:"CAMERA 1"}]}, "EMEN");
  assert.ok(overlap.issues[0].detail.includes("Tamsir IR 3 · CAMERA 1"));
  assert.equal(scheduleView({draft}, "ANDRE", availability).issues, undefined);
  const corrected = scheduleView({draft:[{...slot,member:"BOWO"}]}, "EMEN", availability);
  assert.ok(corrected.issues[0].detail.includes("CAMERA 1"));
});

test("conflict recommendations respect active status, role, leave, overlap and travel", () => {
  const template = slotsForMonth("2027-04").filter(s=>s.date==="2027-04-04");
  const pick = (location,service,role, member) => ({...template.find(s=>s.location===location&&s.service===service&&s.role===role),member});
  const slots = [
    pick("MOI","IR 3","CAMERA 2","ANDRE"),
    pick("MOI","IR 4","CAMERA 1","BILLY"),
    pick("MOI","IR 3","SWITCHER","EVAN"),
    pick("Tamsir","IR 2","JIMMY JIB","DEDY"),
    pick("Tamsir","IR 3","JIMMY JIB","DEDY"),
  ];
  const before=structuredClone(slots);
  const active=["ANDRE","BILLY","EVAN","DEDY","BOWO","DAUD","EVELYN"];
  const availability=[{member:"ANDRE",kind:"day",day:"2027-04-04"},{member:"DAUD",kind:"day",day:"2027-04-04"}];
  const suggestions = replacementSuggestions(0, slots, availability, active);
  assert.deepEqual(suggestions.map(x=>x.name), ["BILLY","EVELYN"]);
  assert.equal(suggestions[0].reason,"Sudah bertugas di lokasi ini");
  const view = scheduleView({draft:slots},"EMEN",availability,[],[],0,active);
  assert.deepEqual(view.issues[0].suggestions,suggestions);
  assert.deepEqual(slots,before);
  assert.equal(replacementSuggestions(0,slots,availability,[]).length,0);
});
