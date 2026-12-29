"use client";
import { useState } from "react";
import { Button } from "./ui/button";
import { Modal, api } from "./dashboard";
import { ScheduleMatrix } from "./schedule-table";
import type { Slot } from "@/lib/scheduler";
type Preview = { draft: Slot[]; summary: {missing:number}; notes:{description:string}[]; previewHash:string };
export function GenerationAssistant({month,revision,availabilityRevision,existingDraft,close,onSaved}:{
  month:string;revision:number;availabilityRevision:number;existingDraft:boolean;close:()=>void;onSaved:()=>Promise<void>;
}) {
  const [instructions,setInstructions]=useState("");
  const [preview,setPreview]=useState<Preview|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [confirmOverwrite,setConfirmOverwrite]=useState(false);
  const payload={month,revision,availabilityRevision,instructions};
  async function makePreview(){
    setBusy(true);setError("");setPreview(null);setConfirmOverwrite(false);
    try { setPreview(await api("schedule/preview_generate",payload)); }
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  async function saveDraft(){
    if(!preview||existingDraft&&!confirmOverwrite)return;
    setBusy(true);setError("");
    try{await api("schedule/generate",{...payload,previewHash:preview.previewHash});await onSaved();}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <Modal wide title={`Asisten Generate Jadwal · ${month}`} close={()=>{if(!busy)close();}}>
    <p className="text-sm text-slate-600">Tulis instruksi tambahan dengan nama anggota, lokasi, sesi, atau tanggal. Instruksi ini hanya berlaku untuk generate bulan ini, bukan mengubah izin anggota.</p>
    {existingDraft&&<p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Draft sudah ada. Preview aman; hanya tombol Simpan Draft Baru yang akan menggantinya.</p>}
    <label htmlFor="generation-instructions" className="mt-4 block font-semibold">Instruksi tambahan (opsional)</label>
    <textarea id="generation-instructions" rows={4} maxLength={2000} disabled={busy}
      className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm"
      placeholder={"EMEN hanya MOI\nDEDY jangan tanggal 7, 14\nUTAMAKAN EVAN DI TAMSIR IR 1"}
      value={instructions} onChange={e=>{setInstructions(e.target.value);setPreview(null);setConfirmOverwrite(false);setError("");}}/>
    <details className="my-3 rounded-lg bg-slate-50 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Contoh instruksi yang dipahami</summary>
      <ul className="mt-2 space-y-1">
        <li>EMEN hanya MOI</li>
        <li>EMEN hanya MOI IR 1 dan IR 2</li>
        <li>DEDY jangan tanggal 7 (hari Minggu pada bulan terpilih)</li>
        <li>TIMI libur bulan ini</li>
        <li>UTAMAKAN EVAN DI TAMSIR IR 1</li>
      </ul>
      <p className="mt-2 text-xs">Satu instruksi per baris. Izin, role, dan bentrok tetap diperiksa. Instruksi yang tidak dipahami perlu diperbaiki terlebih dahulu.</p>
    </details>
    {error&&<p role="alert" className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <Button disabled={busy} onClick={makePreview}>{busy&&!preview?"Memproses...":"Lihat Preview · belum disimpan"}</Button>
    {preview&&<div className="mt-5 space-y-4">
      <div className="rounded-xl bg-blue-50 p-4 text-sm">
        <h3 className="font-bold">Instruksi yang diterapkan</h3>
        {preview.notes.length?<ul className="mt-2 list-disc pl-5">{preview.notes.map((n,i)=><li key={i}>{n.description}</li>)}</ul>:<p>Tidak ada instruksi tambahan. Jadwal mengikuti aturan biasa.</p>}
        <p className="mt-2 font-semibold">{preview.draft.length-preview.summary.missing} / {preview.draft.length} posisi terisi</p>
        {preview.summary.missing>0&&<p className="mt-1 text-amber-800">Ada posisi kosong. Perbaiki instruksi atau lengkapi draft secara manual sebelum mengirim.</p>}
      </div>
      <ScheduleMatrix rows={preview.draft.map((x,i)=>({x,i}))} caption="Preview jadwal sebelum disimpan" member="EMEN"/>
      <p className="text-sm text-slate-600">Belum ada perubahan di database. Untuk revisi, ubah instruksi lalu lihat preview lagi. Simpan hanya jika sudah cocok.</p>
      {existingDraft&&<label className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><input type="checkbox" checked={confirmOverwrite} onChange={e=>setConfirmOverwrite(e.target.checked)} disabled={busy}/>Saya setuju mengganti draft yang ada dengan preview ini.</label>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy||existingDraft&&!confirmOverwrite} onClick={saveDraft}>{busy?"Menyimpan...":"Simpan Draft Baru"}</Button>
        <Button variant="outline" disabled={busy} onClick={close}>Batal</Button>
      </div>
      <p className="text-xs text-slate-500">Simpan draft tidak mengirim jadwal ke Evan.</p>
    </div>}
  </Modal>;
}
