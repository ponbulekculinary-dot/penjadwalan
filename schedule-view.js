import {historyView} from './schedule-diff.js';
import {assignmentFeedback} from './assignment-plan.js';
import {MEMBER_ROLES, summary, dailyLocationChanges, isUnavailable, unavailableEntries, allowedServices} from './scheduler.js';

export function assignmentReason(member, slot, slots, availability, index) {
  if (!MEMBER_ROLES[member]?.includes(slot.role)) return 'Role tidak sesuai';
  if (isUnavailable(member,slot,availability)) return 'Izin atau batasan ketersediaan';
  const others=slots.filter((s,i)=>i!==index&&s.member===member&&s.date===slot.date);
  if (others.some(s=>s.start<slot.end&&slot.start<s.end)) return 'Jam ibadah bertabrakan';
  if (others.some(s=>s.location!==slot.location && (slot.start>=s.end?slot.start-s.end:s.start-slot.end)<60)) return 'Jeda pindah lokasi kurang dari 60 menit';
  if (dailyLocationChanges(member,slot,others)>1) return 'Maksimal satu kali pindah lokasi per hari';
  return '';
}
// Explain the very same availability rules that blocked the draft; no rules are relaxed.
export function scheduleIssueDetail(issue, slots, availability) {
  const slot = slots[issue.index];
  if (!slot) return "";
  const member = slot.member;
  const session = s => `${s.location} ${s.service} · ${s.role}`;
  if (issue.message === "Izin atau batasan ketersediaan") {
    return unavailableEntries(member, slot, availability).map(entry => {
      if (entry.kind === "day") return "Anggota mengajukan izin pada tanggal ini.";
      if (entry.kind === "month_off") return "Anggota tidak tersedia sepanjang bulan ini.";
      if (entry.kind === "month_morning") return `Anggota hanya tersedia di IR 1 dan IR 2 (${entry.location || "lokasi yang dipilih"}).`;
      const choices = allowedServices(entry).map(s => `${s.location} ${s.service}`).join(", ");
      const when = entry.kind === "day_services" ? "tanggal ini" : "bulan ini";
      return choices ? `Pada ${when}, anggota hanya memilih: ${choices}.` : `Tidak ada sesi yang dipilih untuk ${when}.`;
    }).join(" ");
  }
  if (issue.message === "Role tidak sesuai") {
    return `Posisi yang dapat diisi: ${MEMBER_ROLES[member]?.join(", ") || "tidak terdaftar"}.`;
  }
  if (issue.message === "Jam ibadah bertabrakan") {
    const conflicts = slots.filter((s, i) => i !== issue.index && s.member === member && s.date === slot.date && s.start < slot.end && slot.start < s.end);
    return `Juga bertugas di: ${conflicts.map(session).join("; ")}.`;
  }
  if (issue.message === "Maksimal satu kali pindah lokasi per hari") {
    return `Penugasan pada tanggal ini: ${slots.filter(s => s.member === member && s.date === slot.date).sort((a,b) => a.start-b.start).map(session).join("; ")}.`;
  }
  if (issue.message === "Slot kosong") return "Pilih petugas untuk posisi ini sebelum mengirim jadwal.";
  return "";
}
// Only propose active, eligible members whose current day allows this extra assignment.
export function replacementSuggestions(index, slots, availability, activeMembers = Object.keys(MEMBER_ROLES)) {
  const slot = slots[index];
  if (!slot) return [];
  return [...new Set(activeMembers)]
    .filter(name => name !== slot.member && !assignmentReason(name, slot, slots, availability, index))
    .map(name => {
      const monthly = slots.filter(s => s.member === name);
      const today = monthly.filter(s => s.date === slot.date);
      const sameLocation = today.some(s => s.location === slot.location);
      const reason = sameLocation ? "Sudah bertugas di lokasi ini"
        : today.length ? "Jeda waktu dan perpindahan lokasi mencukupi"
        : "Belum ada tugas pada tanggal ini";
      return { name, reason, sameLocation, dayCount: today.length, monthCount: monthly.length };
    })
    .sort((a, b) => Number(b.sameLocation) - Number(a.sameLocation) || a.monthCount - b.monthCount || a.dayCount - b.dayCount || a.name.localeCompare(b.name))
    .map(({name, reason}) => ({name, reason}));
}
export const canViewTeamPK = member => member === "EMEN" || member === "EVAN";
export function scheduleView(record,member,availability=[],requests=[],history=[],availabilityRevision=0,activeMembers=Object.keys(MEMBER_ROLES)) {
  const manager=['EMEN','EVAN','YUSIFA'].includes(member),draft=record?.draft||null,published=record?.published||null;
  const own=published?.filter(s=>s.member===member)||[];
  const keys=new Set(own.map(s=>[s.date,s.location,s.service].join('|')));
  const clean=s=>({date:s.date,location:s.location,service:s.service,start:s.start,end:s.end,role:s.role,member:s.member});
  const totals=published?summary(published).totals:null;
  const pkReviewer=canViewTeamPK(member);
  const baseline=record?.published||record?.reviewBaseline||[];
  const report=manager&&draft?summary(draft,requests):null;
  const feedback=manager&&draft?assignmentFeedback(draft,availability):{hard:[],warnings:[]};
  const issues=feedback.hard.map(x=>({index:x.index,reason:x.message,detail:scheduleIssueDetail(x,draft,availability)})).concat(feedback.warnings.filter(x=>!x.acknowledged).map(x=>({index:x.indices[0],reason:x.message}))).map(issue=>({...issue,suggestions:replacementSuggestions(issue.index,draft,availability,activeMembers)}));
  return {
    status:manager?record?.status||null:published?'published':null,
    revision:manager?record?.revision||0:undefined, availabilityRevision:manager?availabilityRevision:undefined,
    requiresEmenReview:manager?!!record?.requiresEmenReview:undefined,
    approvalNote:manager?record?.approvalNote||null:null,
    draft:manager?(member==='YUSIFA'?draft?.map(clean)||null:draft):null,draftSummary:pkReviewer?report:null,
    published:manager?(member==='YUSIFA'?published?.map(clean)||null:published):published?own.map(clean):null,
    teammates:manager?[]:published?.filter(s=>keys.has([s.date,s.location,s.service].join('|'))).map(clean)||[],
    counts:published?Object.fromEntries(Object.keys(MEMBER_ROLES).map(n=>[n,published.filter(s=>s.member===n).length])):null,
    ownPK:totals?.[member]??null,totals:pkReviewer?totals:null,publishedAt:record?.publishedAt||null,
    issues:manager?issues:undefined,
    travelWarnings:manager?feedback.warnings:undefined,
    candidates:manager&&member!=='YUSIFA'&&draft?draft.map((s,i)=>Object.keys(MEMBER_ROLES).map(name=>({name,reason:assignmentReason(name,s,draft,availability,i)}))):undefined,
    availability:manager?availability:undefined, requests:manager?requests:undefined,
    reviewBaseline:manager?(pkReviewer?baseline:baseline.map(clean)):undefined,
    reviewBaselineLabel:manager?(published?'Jadwal resmi':'Hasil generate awal'):undefined,
    history:manager?historyView(history):undefined
  };
}

// Evaluate the final arrangement, not the conflicting intermediate single-slot edits.
// Return a copy so a failed validation cannot partially mutate the draft.
export function swapAssignments(slots,index,targetIndex,availability=[]) {
  if(!Number.isInteger(index)||!Number.isInteger(targetIndex)||!slots[index]||!slots[targetIndex]||index===targetIndex)throw new Error('Pilih dua slot yang berbeda dan valid.');
  const a=slots[index],b=slots[targetIndex];
  if(!a.member||!b.member)throw new Error('Tukar tugas memerlukan dua slot terisi. Gunakan Ganti anggota untuk slot kosong.');
  if(a.member===b.member)throw new Error('Kedua slot sudah diisi anggota yang sama.');
  const next=slots.map(s=>({...s}));
  next[index].member=b.member;next[targetIndex].member=a.member;
  const members=new Set([a.member,b.member]),dates=new Set([a.date,b.date]);
  for(const [i,slot] of next.entries()){
    if(!members.has(slot.member)||!dates.has(slot.date))continue;
    const reason=assignmentReason(slot.member,slot,next,availability,i);
    if(reason)throw new Error(`${slot.member} · ${slot.date} · ${slot.location} ${slot.service}: ${reason}.`);
  }
  return next;
}

export function rotateAssignments(slots,indices,availability=[]) {
  if(!Array.isArray(indices)||indices.length<3||indices.length>20||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||!slots[i]?.member))throw new Error('Pilih 3–20 penugasan terisi yang berbeda.');
  if(new Set(indices.map(i=>slots[i].member)).size!==indices.length)throw new Error('Pilih anggota yang berbeda untuk rotasi.');
  const next=slots.map(s=>({...s}));
  indices.forEach((index,n)=>{next[indices[(n+1)%indices.length]].member=slots[index].member});
  const members=new Set(indices.map(i=>slots[i].member));
  for(const [i,slot] of next.entries())if(members.has(slot.member)){
    const reason=assignmentReason(slot.member,slot,next,availability,i);
    if(reason)throw new Error(`${slot.member} · ${slot.date}: ${reason}`);
  }
  return next;
}
