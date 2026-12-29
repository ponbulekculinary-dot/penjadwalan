import { MEMBER_ROLES, SERVICE_RULES, sundays, generate, isUnavailable } from "./scheduler.js";

// Limited Indonesian commands. Every nonempty line must be recognized; no silent guessing.
export function parseGenerationInstructions(text = "", month) {
  if (typeof text !== "string" || text.length > 2000) throw Error("Instruksi maksimal 2.000 karakter.");
  const days = sundays(month);
  const availability = [], requests = [], descriptions = [];
  const lines = text.split(/[\n;]+/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 20) throw Error("Maksimal 20 instruksi, satu per baris.");
  for (const [i, raw] of lines.entries()) {
    const fail = () => { throw Error(`Instruksi ${i+1} belum dipahami. Gunakan contoh di bawah kolom instruksi; tidak ada jadwal yang disimpan.`); };
    let line = raw.toUpperCase().replace(/\s+/g, " ").replace(/[.!]$/, "").trim();
    const preferPrefix = /^UTAMAKAN\s+/.test(line);
    if (preferPrefix) line = line.replace(/^UTAMAKAN\s+/, "");
    const subject = line.match(/^(\S+)\s+(.+)$/);
    if (!subject) fail();
    const member = ["AKU","SAYA","GW","GUE"].includes(subject[1]) ? "EMEN" : subject[1];
    if (!Object.hasOwn(MEMBER_ROLES, member)) fail();
    let rest = subject[2].trim().replace(/\bDI JADWAL(KAN|IN)\b/g,"DIJADWAL$1");
    if (preferPrefix) rest = "UTAMAKAN " + rest;
    const daysOff = rest.match(/^(?:LIBUR|OFF|JANGAN(?:\s+BERTUGAS|\s+DIJADWALKAN|\s+DIJADWALIN)?|TIDAK(?:\s+BERTUGAS|\s+DIJADWALKAN|\s+BISA|\s+AVAILABLE))\s+(?:TANGGAL|TGL)\s+(.+)$/);
    if (daysOff) {
      const nums = daysOff[1].split(/\s*(?:,|\bDAN\b|&)\s*/);
      if (nums.some(n=>!/^\d{1,2}$/.test(n))) fail();
      const dates = [...new Set(nums.map(n=>month+"-"+n.padStart(2,"0")))];
      if(dates.some(d=>!days.includes(d))) throw Error(`Tanggal pada instruksi ${i+1} harus hari Minggu dalam bulan terpilih.`);
      for(const day of dates) availability.push({member,kind:"day",day});
      descriptions.push(`${member}: tidak dijadwalkan tanggal ${dates.map(d=>Number(d.slice(-2))).join(", ")}.`);
      continue;
    }
    if (/^(?:OFF|LIBUR|TIDAK BERTUGAS|TIDAK DIJADWALKAN|JANGAN DIJADWALKAN)\s+BULAN INI$/.test(rest)) {
      availability.push({member,kind:"month_off",month});
      descriptions.push(`${member}: tidak dijadwalkan bulan ini.`);
      continue;
    }
    let mode = "only";
    if (/^(?:UTAMAKAN|PREFER|PRIORITASKAN)\s+/.test(rest)) {
      mode="prefer";rest=rest.replace(/^(?:UTAMAKAN|PREFER|PRIORITASKAN)\s+/,"");
    } else if (/^(?:JANGAN|TIDAK DIJADWALKAN)\s+/.test(rest)) {
      mode="exclude";rest=rest.replace(/^(?:JANGAN|TIDAK DIJADWALKAN)\s+/,"");
    } else if (/^(?:HANYA|CUMA|KHUSUS)\s+/.test(rest)) {
      rest=rest.replace(/^(?:HANYA|CUMA|KHUSUS)\s+/,"");
    } else if (/^(?:MAU|INGIN)\s+/.test(rest) && /\s+(?:AJA|SAJA)$/.test(rest)) {
      rest=rest.replace(/^(?:MAU|INGIN)\s+/,"").replace(/^(?:DIJADWALKAN|DIJADWALIN|BERTUGAS)\s+/,"");
    } else fail();
    rest=rest.replace(/^(?:MAU|INGIN)\s+/,"").replace(/^(?:DIJADWALKAN|DIJADWALIN|BERTUGAS)\s+/,"").replace(/^(?:DI|KE)\s+/,"").replace(/\s+(?:AJA|SAJA)$/,"").trim();
    const loc = rest.match(/^(MOI|TAMSIR)(?:\s+|$)/);
    const location = loc ? (loc[1]==="TAMSIR"?"Tamsir":"MOI") : null;
    if(loc)rest=rest.slice(loc[0].length).trim();
    const irs = [];
    if(rest){
      const first=rest.match(/^IR\s*([1-4])\b(.*)$/);
      if(!first)fail();
      irs.push("IR "+first[1]);rest=first[2].trim();
      while(rest){
        const next=rest.match(/^(?:,\s*|DAN\s+|ATAU\s+|&\s*)(?:IR\s*)?([1-4])\b(.*)$/);
        if(!next)fail();
        irs.push("IR "+next[1]);rest=next[2].trim();
      }
    } else if(!location)fail();
    const services=SERVICE_RULES.filter(s=>(!location||s.location===location)&&(!irs.length||irs.includes(s.service))).map(({location,service})=>({location,service}));
    if(!services.length || irs.some(ir=>!services.some(s=>s.service===ir))) throw Error(`Instruksi ${i+1}: sesi tidak tersedia pada lokasi tersebut.`);
    const label = services.map(s=>s.location+" "+s.service).join(", ");
    if(mode==="prefer"){
      for(const day of days)for(const s of services)requests.push({member,day,...s});
      descriptions.push(`${member}: prioritaskan ${label} (jika memungkinkan).`);
    } else {
      const selected=mode==="exclude"?SERVICE_RULES.filter(s=>!services.some(x=>x.location===s.location&&x.service===s.service)).map(({location,service})=>({location,service})):services;
      if(!selected.length)throw Error(`Instruksi ${i+1} tidak menyisakan sesi. Gunakan "LIBUR BULAN INI" jika memang tidak bertugas.`);
      availability.push({member,kind:"month_services",month,services:selected});
      descriptions.push(`${member}: ${mode==="exclude"?"jangan di":"hanya"} ${label}.`);
    }
  }
  for(const member of Object.keys(MEMBER_ROLES)){
    const rules=availability.filter(x=>x.member===member&&x.kind==="month_services");
    if(rules.length>1 && !SERVICE_RULES.some(s=>!isUnavailable(member,{...s,date:days[0]},rules)))
      throw Error(`Instruksi untuk ${member} saling bertentangan. Ubah aturan lokasi/sesi terlebih dahulu.`);
  }
  return {availability,requests,descriptions};
}
export function generateWithInstructions(month, availability, requests, inactive, text = "") {
  const parsed = parseGenerationInstructions(text,month);
  const restrictions=[...availability,...inactive.map(member=>({member,kind:"month_off",month})),...parsed.availability];
  const preferences=[...requests,...parsed.requests];
  const result=generate(month,restrictions,preferences);
  const notes = parsed.descriptions.map((description,index)=>({description,index}));
  return {...result,notes};
}
