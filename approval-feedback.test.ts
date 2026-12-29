import {test} from "node:test";
import assert from "node:assert/strict";
import {approvalFailure,approvalSuccess,approvalMonth} from "./src/lib/approval-feedback.ts";

test("each approval response confirms the exact recipient, status and revision",()=>{
  for(const [action,status,recipient] of [
    ["submit","pending","Evan"],["approve","pending_final","Yusifa"],
    ["approve_final","published","anggota"],["accept_revision","pending","Evan"],
    ["send_revision","evan_revision","Emen"],["reject","draft","Emen"],
    ["reject_final","draft","Emen"],["decline_revision","draft","Emen"]
  ]){
    const result=approvalSuccess(action,"2027-01",{status,revision:8},"Uji catatan");
    assert.equal(result?.kind,"success");
    assert.equal(result?.revision,8);
    assert.ok((result?.status+" "+result?.detail).toLowerCase().includes(recipient.toLowerCase()),action);
    assert.equal(result?.note,"Uji catatan");
  }
  assert.equal(approvalSuccess("submit","2027-01",{status:"draft",revision:8})?.kind,"uncertain");
  assert.equal(approvalSuccess("approve","2027-01",{status:"pending_final"})?.kind,"uncertain");
  assert.equal(approvalSuccess("plan","2027-01",{status:"draft",revision:8}),null);
  assert.equal(approvalMonth("2027-01"),"Januari 2027");
});

test("error feedback explains rejected and unconfirmed attempts without false success",()=>{
  const conflict=approvalFailure("submit","2027-01",{httpStatus:409,message:"Lengkapi slot kosong dan perbaiki konflik sebelum mengirim atau menyetujui."});
  assert.equal(conflict?.kind,"error");
  assert.match(conflict?.next||"",/Tidak perlu generate ulang/);
  assert.equal(approvalFailure("approve","2027-01",{httpStatus:403,message:"Akun ini tidak diizinkan."})?.kind,"error");
  const network=approvalFailure("approve","2027-01",new Error("Network error"));
  assert.equal(network?.kind,"uncertain");
  assert.match(network?.next||"",/Riwayat & Review/);
  assert.equal(approvalFailure("approve","2027-01",{httpStatus:500,message:"Server error"})?.kind,"uncertain");
});
