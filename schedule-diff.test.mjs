import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assignmentChanges,
  historyView,
  snapshotDraft,
} from "./schedule-diff.js";
const slot = {
  date: "2026-12-06",
  location: "Tamsir",
  service: "IR 1",
  start: 510,
  end: 600,
  role: "SWITCHER",
  member: "AGUS",
  amount: 200000,
  travelExceptions: [{ note: "private audit note" }],
};
test("assignment diff matches positions across reordered arrays and produces safe before/after cards", () => {
  const other = { ...slot, location: "MOI", member: "EMEN" };
  const changes = assignmentChanges(
    [slot, other],
    [
      { ...other, member: "AGUS" },
      { ...slot, member: "EMEN" },
    ],
  );
  assert.equal(changes.length, 2);
  assert.equal(changes[0].before.member, "AGUS");
  assert.equal(changes[0].after.member, "EMEN");
  assert.equal(changes[0].after.amount, undefined);
  assert.equal(changes[0].before.travelExceptions, undefined);
  assert.equal(assignmentChanges([slot, other], [other, slot]).length, 0);
  assert.equal(assignmentChanges([slot], [])[0].after, null);
  assert.equal(assignmentChanges([], [slot])[0].before, null);
});
test("audit presentation retains actual saved revision changes, including generation and status-only decisions", () => {
  const before = JSON.stringify({ draft: [slot] });
  const after = JSON.stringify({ draft: [{ ...slot, member: "ANDRE" }] });
  const events = historyView([
    {
      revision: 2,
      actor: "EMEN",
      action: "plan",
      created: 1,
      before_json: before,
      after_json: after,
    },
    {
      revision: 3,
      actor: "EVAN",
      action: "approve",
      created: 2,
      before_json: after,
      after_json: after,
    },
  ]);
  assert.equal(events[0].changes[0].before.member, "AGUS");
  assert.equal(events[0].changes[0].after.member, "ANDRE");
  assert.equal(events[1].changes.length, 0);
  assert.equal(events[0].before_json, undefined);
  assert.deepEqual(snapshotDraft("bad"), []);
  assert.deepEqual(snapshotDraft({ published: [slot] }), [slot]);
});
