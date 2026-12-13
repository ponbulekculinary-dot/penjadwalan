import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraTourKey, getCameraTour } from "./src/lib/camera-tour.ts";

test("tour anchors to live controls and only shows the appropriate role actions", () => {
  for (const [member, end] of Object.entries({AYU:"Uang Kas Saya",EMEN:"Generate Jadwal",EVAN:"Approve Jadwal",BOWO:"Kelola Uang Kas Anggota",YUSIFA:"Final Approval"})){
    const steps=getCameraTour(member);
    assert.equal(steps.at(-1).menu,end);
    assert.equal(steps.length,member==="YUSIFA"?2:7);
    assert.equal(steps.some(s=>s.target==="availability-month"),member!=="YUSIFA");
    assert.equal(steps.some(s=>s.target==="availability-kind"),member!=="YUSIFA");
  }
});
test("dismissal is versioned and separate per account", () => {
  assert.equal(cameraTourKey("ayu"), cameraTourKey("AYU"));
  assert.notEqual(cameraTourKey("AYU"), cameraTourKey("EMEN"));
  assert.match(cameraTourKey("AYU"),/:v3:/);
});
