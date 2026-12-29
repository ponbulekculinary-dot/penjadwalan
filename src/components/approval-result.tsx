"use client";
import { CircleCheck, CircleAlert, Info } from "lucide-react";
import { Modal } from "./dashboard";
import { Button } from "./ui/button";
import { approvalMonth, type ApprovalFeedback } from "@/lib/approval-feedback";

export function ApprovalResult({feedback,close,reload}:{
  feedback:ApprovalFeedback;close:()=>void;reload:()=>Promise<void>;
}){
  const success=feedback.kind==="success",error=feedback.kind==="error";
  const Icon=success?CircleCheck:error?CircleAlert:Info;
  return <Modal title={success?"Berhasil":error?"Belum berhasil":"Perlu pengecekan"} close={close}>
    <section data-testid="approval-result" aria-live="polite">
      <div className={`rounded-xl p-4 ${success?"bg-emerald-50 text-emerald-900":error?"bg-red-50 text-red-900":"bg-amber-50 text-amber-900"}`}>
        <div className="flex items-start gap-3"><Icon size={26} aria-hidden="true" className="shrink-0"/><div>
          <h3 className="text-lg font-bold">{feedback.title}</h3>
          <p className="mt-1 text-sm">{approvalMonth(feedback.month)}{feedback.revision!==undefined?` · Versi ${feedback.revision}`:""}</p>
          {feedback.status&&<p className="mt-1 font-medium">Status: {feedback.status}</p>}
        </div></div>
        <p className="mt-3 text-sm leading-relaxed">{feedback.detail}</p>
        {feedback.note&&<p className="mt-2 text-sm"><strong>Catatan revisi:</strong> {feedback.note}</p>}
      </div>
      {feedback.next&&<p className="my-3 text-sm text-slate-700"><strong>Langkah berikutnya:</strong> {feedback.next}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={close}>Mengerti</Button>
        {!success&&<Button variant="outline" onClick={async()=>{close();await reload();}}>Muat ulang jadwal</Button>}
      </div>
    </section>
  </Modal>;
}
