export type CameraTourStep = {
  target: string;
  menu: string;
  title: string;
  description: string;
  view?: string;
  tapMenu?: string;
};

const intro: CameraTourStep = {
  target: "nav-personal",
  menu: "Jadwal Saya",
  title: "Cek jadwal pelayananmu",
  description: "Ketuk menu yang disorot untuk membuka jadwal pelayananmu.",
  tapMenu: "personal",
};
const own: CameraTourStep = {
  target: "view-heading",
  menu: "Jadwal Saya",
  title: "Lihat tugas dan posisimu",
  description: "Pilih bulan, lalu cek tanggal, lokasi, sesi ibadah, dan posisimu di jadwal resmi.",
  view: "personal",
};
const availability: CameraTourStep = {
  target: "nav-availability",
  menu: "Ketersediaan & Izin",
  title: "Buka Ketersediaan & Izin",
  description: "Ketuk menu yang disorot untuk melihat formulir pengajuan yang asli.",
  tapMenu: "availability",
};
const month: CameraTourStep = {
  target: "availability-month",
  menu: "Ketersediaan & Izin",
  title: "Pilih bulan pelayanan",
  description: "Ketuk kolom Bulan pelayanan dan pilih bulan yang mau diatur. Belum ada pengajuan yang tersimpan.",
  view: "availability",
};
const kind: CameraTourStep = {
  target: "availability-kind",
  menu: "Ketersediaan & Izin",
  title: "Pilih jenis pengajuan",
  description: "Coba pilih OFF satu bulan penuh atau atur OFF dan jam ibadah per minggu. Panduan ini tidak mengirim pengajuan.",
  view: "availability",
};

const role: Record<string, [string, string, string]> = {
  EMEN: ["generate","Generate Jadwal","Buat usulan, cek detailnya, lalu kirim ke Evan untuk review."],
  EVAN: ["approval","Approve Jadwal","Periksa usulan Emen dan teruskan ke Yusifa kalau sudah sesuai."],
  YUSIFA: ["approval","Final Approval","Periksa jadwal yang sudah direview Evan sebelum menyetujui dan menerbitkannya."],
  BOWO: ["cash-admin","Kelola Uang Kas Anggota","Cari anggota dan bulan yang sesuai untuk mengecek status pembayaran."],
};

export function getCameraTour(member: string): readonly CameraTourStep[] {
  const [view, menu, description] = role[member] ?? ["cash","Uang Kas Saya","Lihat status pembayaran kasmu per bulan."];
  const end: CameraTourStep[] = [
    { target: "nav-"+view, menu, title: "Buka "+menu, description: "Ketuk menu yang disorot untuk membukanya.", tapMenu: view },
    { target: "view-heading", menu, title: menu, description, view },
  ];
  return member==="YUSIFA" ? end : [intro,own,availability,month,kind,...end];
}

export function cameraTourKey(member: string) {
  return "frame-camera-tour:v3:" + encodeURIComponent(member.toUpperCase());
}
