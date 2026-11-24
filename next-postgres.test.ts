import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatch } from "./src/server/api";
import { prisma } from "./src/lib/db";
import { passwordMatches } from "./src/lib/password";
const local = new URL(process.env.DATABASE_URL || "");
if (!["localhost", "127.0.0.1"].includes(local.hostname))
  throw Error("Local isolated tests only");
test("PostgreSQL concurrent revision guard, DB lock bypass protection and hash compatibility", async () => {
  const request = (path: string, data?: unknown, member = "EMEN") =>
    dispatch(
      new Request("http://localhost:3000/api/" + path, {
        method: data === undefined ? "GET" : "POST",
        headers:
          data === undefined ? {} : { "Content-Type": "application/json" },
        body: data === undefined ? undefined : JSON.stringify(data),
      }),
      member,
    );
  const month = "2027-02";
  const before = await (await request("schedule?month=" + month)).json();
  assert.equal(before.revision, 0);
  const payload = {
    month,
    revision: 0,
    availabilityRevision: before.availabilityRevision,
  };
  const results = await Promise.all([
    request("schedule/generate", payload),
    request("schedule/generate", payload),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  await assert.rejects(
    prisma.$executeRawUnsafe(
      "INSERT INTO availability(member,kind,day,month,location,note,created,services_json) VALUES ('AYU','day','2027-02-07','','','',0,'[]')",
    ),
    /SCHEDULE_MONTH_LOCKED/,
  );
  const account = await prisma.user.findUniqueOrThrow({
    where: { name: "AYU" },
  });
  assert.equal(
    passwordMatches(process.env.FRAME_TEST_PASSWORD!, account.password_hash),
    true,
  );
  assert.equal(passwordMatches("wrong", account.password_hash), false);
  await prisma.$disconnect();
});
