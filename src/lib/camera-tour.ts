export type CameraTourStep = {
  menu: string;
  title: string;
  description: string;
  artwork: { label: string; rows: [string, string]; highlight: string };
};

const welcome: CameraTourStep = {
  menu: "Jadwal Kamera",
  artwork: { label: "Beranda", rows: ["Jadwal Saya", "Ketersediaan & Izin"], highlight: "Cara Pakai" },
  title: "Selamat datang!",
  description:
    "Kenali menu yang akan kamu pakai. Kamu bisa lewati tur ini dan membukanya lagi dari Cara Pakai.",
};

const memberSteps: CameraTourStep[] = [
  {
    menu: "Jadwal Saya",
    artwork: { label: "Jadwal Saya", rows: ["Minggu, 20 Des · MOI", "Sesi pagi · Kamera 2"], highlight: "Lihat posisi pelayanan" },
    title: "Cek jadwal pelayananmu",
    description:
      "Lihat tanggal, lokasi, sesi ibadah, dan posisimu di jadwal resmi. Kalau bentrok setelah jadwal terbit, cari pengganti dulu lalu kabari Emen.",
  },
  {
    menu: "Ketersediaan & Izin",
    artwork: { label: "Ketersediaan & Izin", rows: ["Bulan: Desember", "Tanggal izin: 20 Desember"], highlight: "Simpan Pengajuan" },
    title: "Isi ketersediaan atau ajukan izin",
    description:
      "Pilih bulan dan jenis pengajuan, lalu tekan Simpan Pengajuan. Isi sebelum jadwal bulan tersebut dibuat agar bisa dipertimbangkan.",
  },
];

const cashStep: CameraTourStep = {
  menu: "Uang Kas Saya",
  artwork: { label: "Uang Kas Saya", rows: ["November · Sudah Bayar", "Desember · Belum Bayar"], highlight: "Cek status per bulan" },
  title: "Cek status uang kas",
  description: "Lihat status pembayaran kasmu per bulan.",
};

const roleSteps: Partial<Record<string, CameraTourStep>> = {
  EMEN: {
    menu: "Generate Jadwal",
    artwork: { label: "Generate Jadwal", rows: ["Bulan: Januari", "Cek draf sebelum kirim ke Evan"], highlight: "Generate Jadwal" },
    title: "Buat dan ajukan jadwal",
    description:
      "Pilih bulan, buat dan cek usulan, lalu kirim ke Evan untuk review. Kalau Evan mengirim revisi, tinjau dulu sebelum mengirimnya kembali.",
  },
  EVAN: {
    menu: "Approve Jadwal",
    artwork: { label: "Approve Jadwal", rows: ["Usulan dari Emen", "Cek Detail Jadwal"], highlight: "Setujui & Kirim ke Yusifa" },
    title: "Review usulan dari Emen",
    description:
      "Cek penugasan, lalu setujui untuk diteruskan ke Yusifa. Kalau ada revisi, kirim catatannya ke Emen dulu.",
  },
  YUSIFA: {
    menu: "Final Approval",
    artwork: { label: "Final Approval", rows: ["Sudah direview Evan", "Buka Detail Jadwal"], highlight: "Final Approval & Terbitkan" },
    title: "Terbitkan jadwal resmi",
    description:
      "Buka detail jadwal yang sudah disetujui Evan. Setujui untuk menerbitkan dan mengunci jadwal, atau kembalikan ke Emen dengan alasan revisi.",
  },
  BOWO: {
    menu: "Kelola Uang Kas Anggota",
    artwork: { label: "Kelola Uang Kas Anggota", rows: ["Cari anggota", "Pilih periode pembayaran"], highlight: "Tandai pembayaran" },
    title: "Perbarui pembayaran kas anggota",
    description:
      "Pilih anggota dan bulan yang sesuai, lalu simpan status pembayarannya.",
  },
};

export function getCameraTour(member: string): readonly CameraTourStep[] {
  const roleStep = roleSteps[member];
  return member === "YUSIFA"
    ? [welcome, roleSteps.YUSIFA!]
    : [
        welcome,
        ...memberSteps,
        ...(roleStep ? [roleStep] : [cashStep]),
      ];
}

export function cameraTourKey(member: string) {
  // Store only a dismissal flag; separate people on a shared device.
  return "frame-camera-tour:v2:" + encodeURIComponent(member.toUpperCase());
}
