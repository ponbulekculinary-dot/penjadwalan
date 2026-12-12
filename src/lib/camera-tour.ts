export type CameraTourStep = {
  menu: string;
  title: string;
  description: string;
};

const welcome: CameraTourStep = {
  menu: "Jadwal Kamera",
  title: "Selamat datang!",
  description:
    "Kenali menu yang akan kamu pakai. Kamu bisa lewati tur ini dan membukanya lagi dari Cara Pakai.",
};

const memberSteps: CameraTourStep[] = [
  {
    menu: "Jadwal Saya",
    title: "Cek jadwal pelayananmu",
    description:
      "Lihat tanggal, lokasi, sesi ibadah, dan posisimu di jadwal resmi. Kalau bentrok setelah jadwal terbit, cari pengganti dulu lalu kabari Emen.",
  },
  {
    menu: "Ketersediaan & Izin",
    title: "Isi ketersediaan atau ajukan izin",
    description:
      "Pilih bulan dan jenis pengajuan, lalu tekan Simpan Pengajuan. Isi sebelum jadwal bulan tersebut dibuat agar bisa dipertimbangkan.",
  },
];

const cashStep: CameraTourStep = {
  menu: "Uang Kas Saya",
  title: "Cek status uang kas",
  description: "Lihat status pembayaran kasmu per bulan.",
};

const roleSteps: Partial<Record<string, CameraTourStep>> = {
  EMEN: {
    menu: "Generate Jadwal",
    title: "Buat dan ajukan jadwal",
    description:
      "Pilih bulan, buat dan cek usulan, lalu kirim ke Evan untuk review. Kalau Evan mengirim revisi, tinjau dulu sebelum mengirimnya kembali.",
  },
  EVAN: {
    menu: "Approve Jadwal",
    title: "Review usulan dari Emen",
    description:
      "Cek penugasan, lalu setujui untuk diteruskan ke Yusifa. Kalau ada revisi, kirim catatannya ke Emen dulu.",
  },
  YUSIFA: {
    menu: "Final Approval",
    title: "Terbitkan jadwal resmi",
    description:
      "Buka detail jadwal yang sudah disetujui Evan. Setujui untuk menerbitkan dan mengunci jadwal, atau kembalikan ke Emen dengan alasan revisi.",
  },
  BOWO: {
    menu: "Kelola Uang Kas Anggota",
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
  return "frame-camera-tour:v1:" + encodeURIComponent(member.toUpperCase());
}
