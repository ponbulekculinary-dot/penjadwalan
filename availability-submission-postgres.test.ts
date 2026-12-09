import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatch } from "./src/server/api";
import { prisma } from "./src/lib/db";
import {
  ayuExample,
  buildAvailabilitySubmission,
} from "./src/lib/availability-flow";
import { isUnavailable } from "./scheduler.js";
if (
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL || "").hostname,
  )
)
  throw Error("Local isolated tests only");
test("mixed weekly submission persists all rules and rolls back on later failure", async () => {
  const post = (value: unknown, member = "AYU") =>
    dispatch(
      new Request("http://localhost/api/availability-submission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      }),
      member,
    );
  try {
    await prisma.user.update({
      where: { name: "AYU" },
      data: { must_change_password: false },
    });
    const value = buildAvailabilitySubmission(ayuExample());
    assert.equal((await post(value)).status, 201);
    let rows = await prisma.availability.findMany({ where: { member: "AYU" } });
    assert.equal(rows.length, 3);
    const unavailable = (date: string, location: string, service: string) =>
      isUnavailable("AYU", { date, location, service }, rows);
    assert.equal(unavailable("2026-12-06", "MOI", "IR 1"), false);
    assert.equal(unavailable("2026-12-06", "Tamsir", "IR 2"), false);
    assert.equal(unavailable("2026-12-06", "MOI", "IR 3"), true);
    assert.equal(unavailable("2026-12-13", "MOI", "IR 3"), false);
    assert.equal(unavailable("2026-12-13", "Tamsir", "IR 3"), false);
    assert.equal(unavailable("2026-12-13", "MOI", "IR 1"), true);
    assert.equal(unavailable("2026-12-27", "MOI", "IR 1"), true);
    assert.equal(unavailable("2026-12-20", "MOI", "IR 1"), false);
    const revision = await prisma.appMeta.findUniqueOrThrow({
      where: { key: "availability_revision" },
    });
    const failing = structuredClone(value);
    if (failing.kind !== "weekly") throw Error("wrong kind");
    failing.rules[0].services = [{ location: "MOI", service: "IR 4" }];
    assert.equal(
      (await post(failing)).status,
      409,
      "duplicate OFF on final week rejects entire save",
    );
    assert.deepEqual(
      await prisma.availability.findMany({ where: { member: "AYU" } }),
      rows,
      "earlier weekly update rolled back",
    );
    assert.deepEqual(
      await prisma.appMeta.findUnique({
        where: { key: "availability_revision" },
      }),
      revision,
    );
    const invalid = structuredClone(value);
    if (invalid.kind !== "weekly") throw Error("wrong kind");
    invalid.rules[0].date = "2027-01-03";
    assert.equal((await post(invalid)).status, 400);
    invalid.rules[0].date = "2026-12-07";
    assert.equal((await post(invalid)).status, 400);
    invalid.rules[0].date = "2026-12-06";
    invalid.rules[0].services = [{ location: "Tamsir", service: "IR 4" }];
    assert.equal((await post(invalid)).status, 400);
    await prisma.scheduleMonthLock.create({
      data: { month: "2026-12", created: BigInt(Date.now()) },
    });
    assert.equal((await post(value)).status, 409);
    assert.deepEqual(
      await prisma.availability.findMany({ where: { member: "AYU" } }),
      rows,
    );
    assert.equal(
      (await post({ kind: "month_off", month: "2027-01", note: "" })).status,
      201,
    );
    await prisma.user.update({
      where: { name: "ANDRE" },
      data: { must_change_password: true },
    });
    assert.equal(
      (await post({ kind: "month_off", month: "2027-01", note: "" }, "ANDRE"))
        .status,
      403,
    );
  } finally {
    await prisma.$disconnect();
  }
});
