import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatch } from "./src/server/api";
import { prisma } from "./src/lib/db";
import { hashPassword, passwordMatches } from "./src/lib/password";
import { randomBytes } from "node:crypto";

const target = new URL(process.env.DATABASE_URL || "");
if (!["localhost", "127.0.0.1"].includes(target.hostname) || process.env.FRAME_ALLOW_FIXTURE_PROVISION !== "yes")
  throw Error("This test requires an explicitly authorized local fixture database.");

test("initial password gates all business APIs and password changes revoke stale sessions", async () => {
  const next = randomBytes(24).toString("base64");
  const call = (path: string, data?: unknown, version = 1) => dispatch(new Request("http://localhost/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  }), "EMEN", version);
  try {
    await prisma.user.update({ where: { name: "EMEN" }, data: { password_hash: hashPassword("Password123"), must_change_password: true, password_version: 1 } });
    for (const path of ["state", "schedule?month=2026-12", "dues", "exchanges", "generation-members", "health"]) {
      const result = await call(path);
      assert.equal(result.status, 403, path);
      assert.equal((await result.json()).code, "PASSWORD_CHANGE_REQUIRED");
    }
    const writes = [["leave-dates", { dates: ["2027-01-03"] }], ["generation-members", { member: "AYU", active: false }]] as const;
    for (const [path, data] of writes) assert.equal((await call(path, data)).status, 403);
    for (const [current, candidate] of [["wrong", next], ["Password123", "Password123"], ["Password123", "short"]])
      assert.equal((await call("password", { current, next: candidate })).status, 400);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { name: "EMEN" } })).must_change_password, true);
    assert.equal((await call("password", { current: "Password123", next })).status, 200);
    const account = await prisma.user.findUniqueOrThrow({ where: { name: "EMEN" } });
    assert.equal(account.must_change_password, false);
    assert.equal(account.password_version, 2);
    assert.equal(passwordMatches("Password123", account.password_hash), false);
    assert.equal(passwordMatches(next, account.password_hash), true);
    assert.equal((await call("state")).status, 401, "stale bootstrap session");
    assert.equal((await call("password", { current: "Password123", next }, 1)).status, 401);
    assert.equal((await call("state", undefined, 2)).status, 200);
    assert.equal((await call("schedule?month=2026-12", undefined, 2)).status, 200);
    const later = randomBytes(24).toString("base64");
    assert.equal((await call("password", { current: next, next: later }, 2)).status, 200);
    assert.equal((await call("state", undefined, 2)).status, 401);
    assert.equal((await call("state", undefined, 3)).status, 200);
  } finally { await prisma.$disconnect(); }
});
