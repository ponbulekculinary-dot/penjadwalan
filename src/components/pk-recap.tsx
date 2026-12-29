"use client";
import { useState } from "react";
import { Card } from "./dashboard";
import { Input } from "./ui/input";
import { canViewTeamPK } from "../../schedule-view.js";
import type { Slot } from "@/lib/scheduler";
type Data=Record<string,any>;
const currency=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
export function PKRecap({member,schedule,month,source,setSource,loading=false}:{
  member:string;schedule:Data;month:string;source:string;setSource:(x:string)=>void;loading?:boolean;
}){
  const [search,setSearch]=useState("");
  if(!canViewTeamPK(member))return null;
  const hasDraft=!!schedule.draft?.length && !!schedule.draftSummary?.totals;
  const hasPublished=!!schedule.published?.length && !!schedule.totals;
  // Do not show a blank/zero official recap when only a draft exists.
  const selected=source==="published"&&hasPublished?"published":source==="draft"&&hasDraft?"draft":hasPublished?"published":hasDraft?"draft":null;
  const slots:Slot[]=selected==="draft"?schedule.draft:selected==="published"?schedule.published:[];
  const totals:Record<string,number>=selected==="draft"?schedule.draftSummary.totals:selected==="published"?schedule.totals:{};
  const members=Object.keys(totals).sort();
  const grandTotal=Object.values(totals).reduce((a,b)=>a+b,0);
  return <Card>
    <h2 className="text-lg font-bold">Rekap PK Anggota · {month}</h2>
    <p className="mt-1 text-sm text-slate-600">Total Persembahan Kasih seluruh anggota, berdasarkan bulan dan versi jadwal. Hanya Emen dan Evan.</p>
    {loading?<p role="status" className="mt-3">Memuat rekap PK…</p>:selected?<>
      <label className="mt-4 block text-sm font-semibold">Versi jadwal
        <select aria-label="Versi rekap PK" className="mt-1 block w-full max-w-60" value={selected} onChange={e=>setSource(e.target.value)}>
          <option value="published" disabled={!hasPublished}>Jadwal resmi</option>
          <option value="draft" disabled={!hasDraft}>Draft / usulan</option>
        </select>
      </label>
      <div className="my-4 rounded-xl bg-blue-50 p-4">
        <p className="text-sm text-blue-800">{selected==="draft"&&schedule.status!=="published"?"Estimasi PK draft · belum resmi":"PK jadwal resmi"}</p>
        <p className="mt-1 text-2xl font-bold">{currency(grandTotal)}</p>
        <p className="text-sm text-slate-600">{slots.filter(s=>s.member).length} penugasan terisi</p>
      </div>
      <Input placeholder="Cari anggota" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-sm">
        <caption className="sr-only">Total PK seluruh anggota</caption>
        <thead><tr><th>Anggota</th><th>Jumlah Penugasan</th><th>Total PK</th></tr></thead>
        <tbody>{members.filter(n=>n.toLowerCase().includes(search.toLowerCase())).map(n=><tr key={n}><td>{n}</td><td>{slots.filter(s=>s.member===n).length}</td><td>{currency(totals[n])}</td></tr>)}</tbody>
      </table></div>
    </>:<p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Belum ada jadwal untuk bulan ini. Pilih bulan yang sudah memiliki draft atau jadwal resmi.</p>}
  </Card>
}
