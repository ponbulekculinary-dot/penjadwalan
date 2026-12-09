"use client";
import { useState } from "react";
import { ArrowLeft, FlaskConical, RotateCcw, WandSparkles } from "lucide-react";
import { AvailabilityFlow, kindText } from "./availability-flow";
import { Button } from "./ui/button";
import {
  ayuExample,
  blankAvailability,
  type AvailabilityDraft,
  type AvailabilitySubmission,
} from "@/lib/availability-flow";
export function AvailabilityFlowDemo() {
  const [initial, setInitial] = useState(ayuExample);
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState<
    Array<{
      id: number;
      draft: AvailabilityDraft;
      value: AvailabilitySubmission;
    }>
  >([]);
  const [message, setMessage] = useState("");
  function reset(example: boolean) {
    setInitial(example ? ayuExample() : blankAvailability());
    setRevision((x) => x + 1);
    setMessage("");
    if (!example) setSaved([]);
  }
  return (
    <main className="min-h-screen bg-[#f5f8fe] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <a
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-blue-700"
            href="https://penjadwalan-five.vercel.app"
            target="_blank"
            rel="noreferrer"
          >
            <ArrowLeft size={16} />
            Website live
          </a>
          <span className="flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            <FlaskConical size={15} />
            Demo interaktif · data contoh
          </span>
        </div>
        <header className="mb-7">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-blue-600">
            AYU · TIM KAMERA
          </p>
          <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">
            Izin & Ketersediaan
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-500">
            Pilih bulan, tentukan jenis pengajuan, lalu atur Minggu yang kamu
            inginkan. Lokasi dan waktu boleh berbeda untuk setiap Minggu.
          </p>
        </header>
        <div className="mb-6 flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => reset(true)}>
            <WandSparkles size={16} />
            Isi Contoh Ayu
          </Button>
          <Button variant="ghost" onClick={() => reset(false)}>
            <RotateCcw size={16} />
            Mulai dari Kosong
          </Button>
        </div>
        <p className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-relaxed text-blue-900">
          Contoh Ayu: Minggu ke-1 hanya pagi; Minggu ke-2 hanya siang + sore;
          Minggu ke-4 OFF seharian. Minggu ke-3 tetap normal. Semua masuk dalam
          satu pengajuan, cukup sekali simpan.
        </p>
        {message && (
          <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            {message}
          </p>
        )}
        <AvailabilityFlow
          key={revision}
          initial={initial}
          onSave={(draft, value) => {
            setSaved((items) => [{ id: Date.now(), draft, value }, ...items]);
            setMessage(
              "Simulasi berhasil disimpan. Ringkasan tercatat di bawah. Tidak ada data website live yang berubah.",
            );
          }}
        />
        {!!saved.length && (
          <section
            className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            aria-label="Riwayat simulasi"
            id="riwayat-simulasi"
          >
            <h2 className="text-lg font-bold">Riwayat Simulasi</h2>
            <p className="mt-1 text-xs text-slate-500">
              Hanya untuk sesi demo ini; hilang saat halaman dimuat ulang.
            </p>
            <div className="mt-4 divide-y">
              {saved.map((item) => (
                <div key={item.id} className="py-4 text-sm">
                  <p className="font-bold">
                    AYU · {item.draft.month} · {kindText[item.value.kind]}
                  </p>
                  {item.value.kind === "month_off" ? (
                    <p className="mt-2 text-slate-600">OFF satu bulan penuh.</p>
                  ) : (
                    item.value.rules.map((rule) => (
                      <p key={rule.date} className="mt-2 text-slate-600">
                        {new Date(rule.date + "T12:00:00Z").toLocaleDateString(
                          "id-ID",
                          {
                            day: "numeric",
                            month: "long",
                            timeZone: "Asia/Jakarta",
                          },
                        )}
                        :{" "}
                        {rule.mode === "off"
                          ? "OFF seharian"
                          : "Hanya bisa: " +
                            rule.services
                              .map((s) => `${s.location} ${s.service}`)
                              .join(", ")}
                      </p>
                    ))
                  )}
                  {item.value.note && (
                    <p className="mt-2 whitespace-pre-wrap break-words text-slate-500">
                      {item.value.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
