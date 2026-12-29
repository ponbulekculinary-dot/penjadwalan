const outcomes = {
  submit: { status:"pending", title:"Jadwal berhasil dikirim ke Evan", label:"Menunggu review Evan", detail:"Evan sekarang dapat meninjau draft di akunnya. Setelah Evan menyetujui, jadwal diteruskan ke Yusifa. Anggota belum melihat jadwal resmi.", action:"Kirim ke Evan" },
  approve: { status:"pending_final", title:"Jadwal berhasil disetujui dan dikirim ke Yusifa", label:"Menunggu final approval Yusifa", detail:"Yusifa sekarang dapat melakukan final approval. Jadwal belum terbit ke anggota sampai Yusifa menyetujui.", action:"Setujui dan kirim ke Yusifa" },
  approve_final: { status:"published", title:"Jadwal berhasil diterbitkan", label:"Jadwal resmi terbit", detail:"Final approval Yusifa selesai. Anggota sekarang dapat melihat jadwal resmi. Jadwal bulan ini terkunci.", action:"Final approval dan terbitkan" },
  accept_revision: { status:"pending", title:"Revisi berhasil disetujui dan dikirim ulang ke Evan", label:"Menunggu review ulang Evan", detail:"Evan akan meninjau versi revisi sebelum meneruskannya ke Yusifa. Jadwal belum terbit.", action:"Setujui revisi dan kirim ulang ke Evan" },
  send_revision: { status:"evan_revision", title:"Revisi berhasil dikirim ke Emen", label:"Menunggu pemeriksaan revisi Emen", detail:"Emen dapat membaca catatan dan memeriksa perubahan. Setelah disetujui Emen, Evan perlu melakukan review ulang.", action:"Kirim revisi ke Emen" },
  reject: { status:"draft", title:"Jadwal dikembalikan ke Emen", label:"Draft · perlu revisi Emen", detail:"Emen dapat membaca alasan revisi dan memperbaiki draft. Setelah selesai, Emen bisa mengirimnya kembali ke Evan.", action:"Minta revisi dari Emen" },
  reject_final: { status:"draft", title:"Jadwal dikembalikan ke Emen", label:"Draft · perlu revisi Emen", detail:"Emen perlu memperbaiki draft sesuai catatan Yusifa. Jadwal kemudian kembali ke review Evan dan final approval Yusifa.", action:"Kembalikan jadwal untuk revisi" },
  decline_revision: { status:"draft", title:"Jadwal berhasil dikembalikan ke draft", label:"Draft · perlu revisi Emen", detail:"Emen dapat melanjutkan revisi. Jadwal perlu dikirim kembali ke Evan setelah siap.", action:"Kembalikan ke draft Emen" },
} as const;
export type ApprovalFeedback = {kind:"success"|"error"|"uncertain";title:string;month:string;status?:string;revision?:number;detail:string;next?:string;note?:string};
export const isApprovalAction = (action:string):action is keyof typeof outcomes => Object.hasOwn(outcomes,action);
export function approvalMonth(month:string){
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(month+"-01T00:00:00Z")) : month;
}
export function approvalSuccess(action:string,month:string,response:Record<string,unknown>,note?:string):ApprovalFeedback|null{
  if(!isApprovalAction(action))return null;
  const info=outcomes[action];
  // A 2xx without the exact expected state is not confirmation of a successful transition.
  if(!response || response.status!==info.status || typeof response.revision!=="number")
    return {kind:"uncertain",title:"Hasil proses belum terkonfirmasi",month,detail:`Sistem belum mengonfirmasi proses “${info.action}”.`,next:"Muat ulang jadwal dan periksa status atau Riwayat & Review sebelum mencoba lagi."};
  return {kind:"success",title:info.title,month,status:info.label,revision:response.revision,detail:info.detail,...(note?{note}:{})};
}
export function approvalFailure(action:string,month:string,error:unknown):ApprovalFeedback|null{
  if(!isApprovalAction(action))return null;
  const info=outcomes[action];
  const e=error as {message?:string;httpStatus?:number;code?:string}|null;
  const status=e?.httpStatus;
  // A lost response or server failure can happen after the save; never assert it definitely failed.
  if(typeof status!=="number"||status<400||status>=500||status===408)
    return {kind:"uncertain",title:"Hasil proses belum terkonfirmasi",month,detail:`Sistem belum dapat memastikan proses “${info.action}”.`,next:"Muat ulang jadwal dan periksa status atau Riwayat & Review sebelum mencoba lagi."};
  const message=e?.message||"Permintaan ditolak oleh sistem.";
  const next=status===401||status===403
    ? "Periksa apakah kamu sudah login dengan akun yang berwenang, lalu coba lagi."
    : /slot kosong|konflik|masalah|bentrok/i.test(message)
      ? "Muat ulang, lalu buka daftar masalah di Detail Jadwal dan perbaiki posisi yang bermasalah. Tidak perlu generate ulang."
      : /catatan|alasan/i.test(message)
        ? "Lengkapi catatan revisi, lalu kirim kembali."
        : "Muat ulang jadwal untuk memperoleh status dan versi terbaru sebelum melanjutkan.";
  return {kind:"error",title:`${info.action} belum berhasil`,month,detail:message,next};
}
