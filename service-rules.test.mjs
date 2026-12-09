import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.js";
import { d1, migrate } from "./test-support.mjs";
import { isUnavailable, generate, MEMBER_ROLES } from "./scheduler.js";
export async function serviceRulesScenario(call, db) {
  const choices = [
    { location: "Tamsir", service: "IR 1" },
    { location: "Tamsir", service: "IR 2" },
  ];
  const payload = {
    period: "week",
    intent: "prefer",
    location: "Tamsir",
    dates: ["2027-01-03", "2027-01-17", "2027-01-31"],
    services: choices,
    note: "Three Sundays",
  };
  assert.equal((await call("DEDY", payload)).status, 201);
  let rows = (
    await db.prepare("SELECT * FROM requests WHERE member='DEDY'").all()
  ).results;
  assert.equal(rows.length, 6);
  assert.deepEqual([...new Set(rows.map((x) => x.day))].sort(), payload.dates);
  assert.ok(rows.every((x) => x.location === "Tamsir"));
  assert.equal(
    (await db.prepare("SELECT * FROM availability WHERE member='DEDY'").all())
      .results.length,
    0,
    "preferences do not constrain availability",
  );
  const snapshot = JSON.stringify(rows);
  assert.equal(
    (await call("DEDY", { ...payload, dates: ["2027-01-10", "2027-01-17"] }))
      .status,
    409,
  );
  rows = (await db.prepare("SELECT * FROM requests WHERE member='DEDY'").all())
    .results;
  assert.equal(
    JSON.stringify(rows),
    snapshot,
    "one duplicate must reject the whole batch",
  );
  assert.equal(
    (
      await call("AYU", {
        ...payload,
        services: [{ location: "MOI", service: "IR 1" }],
      })
    ).status,
    400,
  );
  assert.equal(
    (await call("AYU", { ...payload, dates: ["2027-01-04"] })).status,
    400,
  );
  assert.equal(
    (await call("AYU", { ...payload, dates: ["2027-02-30"] })).status,
    400,
  );
  assert.equal(
    (
      await call("AYU", {
        ...payload,
        period: "session",
        services: choices,
        dates: ["2027-01-17"],
      })
    ).status,
    400,
  );
  assert.equal(
    (await call("AYU", { ...payload, intent: "only", dates: ["2027-01-17"] }))
      .status,
    201,
  );
  let availability = (
    await db.prepare("SELECT * FROM availability WHERE member='AYU'").all()
  ).results;
  const slot = { date: "2027-01-17", location: "Tamsir", service: "IR 1" };
  assert.equal(isUnavailable("AYU", slot, availability), false);
  assert.equal(
    isUnavailable("AYU", { ...slot, location: "MOI" }, availability),
    true,
  );
  assert.equal(
    isUnavailable("AYU", { ...slot, service: "IR 3" }, availability),
    true,
  );
  assert.equal(
    isUnavailable(
      "AYU",
      { ...slot, date: "2027-01-24", location: "MOI" },
      availability,
    ),
    false,
  );
  const generated = generate(
    "2027-01",
    [
      ...availability,
      ...Object.keys(MEMBER_ROLES)
        .filter((x) => x !== "AYU")
        .map((member) => ({ member, kind: "day", day: "2027-01-17" })),
    ],
    [],
  );
  assert.ok(
    generated.slots.some((x) => x.member === "AYU" && x.date === "2027-01-17"),
  );
  assert.ok(
    generated.slots
      .filter((x) => x.member === "AYU" && x.date === "2027-01-17")
      .every(
        (x) => x.location === "Tamsir" && ["IR 1", "IR 2"].includes(x.service),
      ),
  );
  assert.equal(
    (
      await call("AYU", {
        ...payload,
        intent: "only",
        dates: ["2027-01-17"],
        services: [choices[1]],
      })
    ).status,
    201,
  );
  assert.equal(
    (await db.prepare("SELECT * FROM availability WHERE member='AYU'").all())
      .results.length,
    1,
    "edit replaces dated whitelist",
  );
  assert.equal(
    (
      await call("AYU", {
        ...payload,
        dates: ["2027-01-17"],
        services: [choices[0]],
      })
    ).status,
    409,
    "preference cannot contradict a required limit",
  );
  assert.equal(
    (
      await call("AYU", {
        period: "month",
        intent: "only",
        month: "2027-03",
        location: "Tamsir",
        services: choices,
      })
    ).status,
    201,
  );
  availability = (
    await db.prepare("SELECT * FROM availability WHERE member='AYU'").all()
  ).results;
  assert.equal(
    isUnavailable(
      "AYU",
      { ...slot, date: "2027-03-07", location: "MOI" },
      availability,
    ),
    true,
  );
  assert.equal(
    (
      await call("BOWO", {
        period: "month",
        intent: "prefer",
        month: "2027-03",
        location: "Tamsir",
        services: [choices[0]],
      })
    ).status,
    201,
  );
  assert.equal(
    (await db.prepare("SELECT * FROM requests WHERE member='BOWO'").all())
      .results.length,
    4,
    "monthly preference expands four Sundays",
  );
  assert.equal(
    (
      await call("BILLY", {
        period: "session",
        intent: "unavailable",
        dates: ["2027-01-24"],
        location: "Tamsir",
        services: [choices[1]],
      })
    ).status,
    201,
  );
  availability = (
    await db.prepare("SELECT * FROM availability WHERE member='BILLY'").all()
  ).results;
  assert.equal(
    isUnavailable(
      "BILLY",
      { ...slot, date: "2027-01-24", service: "IR 2" },
      availability,
    ),
    true,
  );
  assert.equal(
    isUnavailable(
      "BILLY",
      { ...slot, date: "2027-01-24", location: "MOI", service: "IR 2" },
      availability,
    ),
    false,
  );
  await db
    .prepare("INSERT INTO schedule_month_locks(month,created) VALUES (?,?)")
    .bind("2027-02", Date.now())
    .run();
  const locked = await call("AGUS", {
    ...payload,
    dates: ["2027-01-31", "2027-02-07"],
  });
  assert.equal(locked.status, 409);
  assert.equal((await locked.json()).code, "SCHEDULE_MONTH_LOCKED");
  assert.equal(
    (await db.prepare("SELECT * FROM requests WHERE member='AGUS'").all())
      .results.length,
    0,
  );
  assert.equal(
    (
      await call("AGUS", {
        ...payload,
        intent: "only",
        dates: ["2027-01-31", "2027-02-07"],
      })
    ).status,
    409,
  );
  assert.equal(
    (await db.prepare("SELECT * FROM availability WHERE member='AGUS'").all())
      .results.length,
    0,
  );
}
if (process.env.FRAME_SERVICE_RULES_POSTGRES !== "yes")
  test("multi-date preferences and required limits: persistence, location scope, atomic conflict/lock rejection and generator constraints", async () => {
    const sqlite = new DatabaseSync(":memory:");
    migrate(sqlite);
    const db = d1(sqlite);
    try {
      await serviceRulesScenario(
        (member, data) =>
          worker.fetch(
            new Request("http://localhost/api/service-rules", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            }),
            { DB: db, authenticatedMember: member },
          ),
        db,
      );
    } finally {
      sqlite.close();
    }
  });
