import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraTourKey, getCameraTour } from "./src/lib/camera-tour.ts";

const menus = (member) => getCameraTour(member).map((step) => step.menu);
test("shows only the actions appropriate to each dashboard role", () => {
  const common = ["Jadwal Kamera", "Jadwal Saya", "Ketersediaan & Izin"];
  assert.deepEqual(menus("AYU"), [...common, "Uang Kas Saya"]);
  assert.deepEqual(menus("EMEN"), [...common, "Generate Jadwal"]);
  assert.deepEqual(menus("EVAN"), [...common, "Approve Jadwal"]);
  assert.deepEqual(menus("BOWO"), [...common, "Kelola Uang Kas Anggota"]);
  assert.deepEqual(menus("YUSIFA"), ["Jadwal Kamera", "Final Approval"]);
});
test("dismissal is separate per account and stable across logins", () => {
  assert.equal(cameraTourKey("ayu"), cameraTourKey("AYU"));
  assert.notEqual(cameraTourKey("AYU"), cameraTourKey("EMEN"));
});
