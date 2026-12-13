"use client";
import { useState } from "react";
import { CalendarDays, Check, Clock3, MapPin } from "lucide-react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { SERVICE_RULES, sundays } from "@/lib/scheduler";
import {
  BANDS,
  bandServices,
  buildAvailabilitySubmission,
  changeLocation,
  emptyWeek,
  selectedServices,
  serviceKey,
  type AvailabilityDraft,
  type AvailabilitySubmission,
  type ChoiceKind,
  type Location,
  type WeekChoice,
} from "@/lib/availability-flow";
const card =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const monthText = (month: string) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
    ? new Date(month + "-01T12:00:00Z").toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    : "Belum dipilih";
const dateText = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
const clock = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export const kindText: Record<string, string> = {
  month_off: "OFF satu bulan penuh",
  weekly: "Atur OFF & Jam Ibadah per Minggu",
};
function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="mb-4 flex items-center gap-3 text-base font-bold">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-600 text-sm text-white">
        {n}
      </span>
      {children}
    </h2>
  );
}
export function AvailabilityFlow({
  initial,
  onSave,
  simulation = true,
  memberName = "Ayu",
}: {
  initial: AvailabilityDraft;
  onSave: (
    draft: AvailabilityDraft,
    value: AvailabilitySubmission,
  ) => void | Promise<void>;
  simulation?: boolean;
  memberName?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const dates = /^\d{4}-(0[1-9]|1[0-2])$/.test(draft.month)
    ? sundays(draft.month)
    : [];
  const picked = Object.keys(draft.weeks).sort();
  function update(next: Partial<AvailabilityDraft>) {
    setDraft({ ...draft, ...next });
    setError("");
    setSaved(false);
  }
  function weekUpdate(date: string, value: WeekChoice) {
    update({ weeks: { ...draft.weeks, [date]: value } });
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form
        className="min-w-0 space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            const value = buildAvailabilitySubmission(draft);
            setError("");
            await onSave(structuredClone(draft), value);
            setSaved(true);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <section className={card} data-camera-guide="availability-month">
          <Step n={1}>Pilih bulan</Step>
          <label className="block space-y-2">
            Bulan pelayanan
            <Input
              type="month"
              value={draft.month}
              required
              onChange={(e) => update({ month: e.target.value, weeks: {} })}
            />
          </label>
        </section>
        <section className={card} data-camera-guide="availability-kind">
          <Step n={2}>Pilih jenis pengajuan</Step>
          <fieldset className="space-y-3" disabled={!dates.length}>
            <legend className="sr-only">Jenis pengajuan</legend>
            {(["month_off", "weekly"] as ChoiceKind[]).map((kind) => (
              <label
                key={kind}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${draft.kind === kind ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:border-blue-200"}`}
              >
                <input
                  className="mt-1 accent-blue-600"
                  type="radio"
                  name="kind"
                  value={kind}
                  checked={draft.kind === kind}
                  onChange={() =>
                    update({
                      kind,
                      ...(kind === "month_off" ? { weeks: {} } : {}),
                    })
                  }
                />
                <span>
                  <span className="block font-semibold text-slate-900">
                    {kindText[kind]}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                    {kind === "month_off"
                      ? "Tidak melayani selama bulan yang dipilih."
                      : "Pilih Minggu, lalu atur OFF seharian atau jam ibadah tertentu. Boleh digabung dalam satu pengajuan."}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        </section>
        {draft.kind && draft.kind !== "month_off" && !!dates.length && (
          <section className={card}>
            <Step n={3}>Pilih Minggu</Step>
            <p className="mb-4 text-sm text-slate-500">
              Boleh pilih lebih dari satu Minggu, berurutan atau terpisah.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {dates.map((date, i) => (
                <label
                  key={date}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${draft.weeks[date] ? "border-blue-400 bg-blue-50" : "border-slate-200"}`}
                >
                  <input
                    type="checkbox"
                    checked={!!draft.weeks[date]}
                    aria-label={`Minggu ke-${i + 1} · ${dateText(date)}`}
                    onChange={(e) => {
                      const next = { ...draft.weeks };
                      if (e.target.checked) next[date] = emptyWeek();
                      else delete next[date];
                      update({ weeks: next });
                    }}
                  />
                  <span>
                    <span className="block font-semibold text-slate-800">
                      Minggu ke-{i + 1}
                    </span>
                    <span className="text-xs text-slate-500">
                      {dateText(date)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Setiap Minggu boleh berbeda: OFF seharian atau hanya bisa pada jam
              tertentu. Minggu yang tidak dipilih mengikuti ketersediaan normal.
            </p>
          </section>
        )}
        {draft.kind &&
          draft.kind !== "month_off" &&
          picked.map((date) => {
            const week = draft.weeks[date];
            const ordinal = dates.indexOf(date) + 1;
            const services = selectedServices(week);
            return (
              <section
                className={card}
                key={date}
                aria-label={`Atur Minggu ke-${ordinal}`}
              >
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700">
                    <CalendarDays size={19} />
                  </span>
                  <div>
                    <h2 className="font-bold">Minggu ke-{ordinal}</h2>
                    <p className="text-sm text-slate-500">{dateText(date)}</p>
                  </div>
                </div>
                <fieldset className="mb-5 grid gap-2 sm:grid-cols-2">
                  <legend className="mb-3 text-sm font-semibold">
                    Pengajuan Minggu ke-{ordinal}
                  </legend>
                  {(["limited", "off"] as const).map((mode) => (
                    <label
                      key={mode}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm ${week.mode === mode ? "border-blue-400 bg-blue-50" : "border-slate-200"}`}
                    >
                      <input
                        type="radio"
                        name={`mode-${date}`}
                        checked={week.mode === mode}
                        aria-label={`Minggu ke-${ordinal}: ${mode === "off" ? "OFF seharian" : "Hanya bisa jam ibadah tertentu"}`}
                        onChange={() => weekUpdate(date, { ...week, mode })}
                      />
                      {mode === "off"
                        ? "OFF seharian"
                        : "Hanya bisa jam ibadah tertentu"}
                    </label>
                  ))}
                </fieldset>
                {week.mode === "off" ? (
                  <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">
                    Tidak dijadwalkan pelayanan seharian pada Minggu ini.
                  </p>
                ) : (
                  <>
                    <label className="block space-y-2">
                      Lokasi Minggu ke-{ordinal}
                      <select
                        value={week.location}
                        onChange={(e) =>
                          weekUpdate(
                            date,
                            changeLocation(week, e.target.value as Location),
                          )
                        }
                      >
                        <option value="">Semua lokasi · MOI & Tamsir</option>
                        <option value="MOI">MOI</option>
                        <option value="Tamsir">Tamsir</option>
                      </select>
                    </label>
                    {!week.custom ? (
                      <fieldset className="mt-5 space-y-3">
                        <legend className="mb-3 text-sm font-semibold">
                          Waktu pelayanan
                        </legend>
                        {BANDS.filter(
                          (band) => bandServices(band.id, week.location).length,
                        ).map((band) => (
                          <label
                            key={band.id}
                            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${week.bands.includes(band.id) ? "border-blue-400 bg-blue-50" : "border-slate-200"}`}
                          >
                            <input
                              type="checkbox"
                              className="mt-1"
                              aria-label={`Minggu ke-${ordinal}: ${band.label}`}
                              checked={week.bands.includes(band.id)}
                              onChange={(e) =>
                                weekUpdate(date, {
                                  ...week,
                                  bands: e.target.checked
                                    ? [...week.bands, band.id]
                                    : week.bands.filter((x) => x !== band.id),
                                })
                              }
                            />
                            <span>
                              <span className="block font-semibold text-slate-900">
                                {band.label}
                              </span>
                              {["MOI", "Tamsir"].map((location) => {
                                const items = bandServices(
                                  band.id,
                                  week.location,
                                ).filter((s) => s.location === location);
                                return items.length ? (
                                  <span
                                    key={location}
                                    className="mt-1 block text-xs leading-relaxed text-slate-500"
                                  >
                                    {location}:{" "}
                                    {items
                                      .map(
                                        (s) =>
                                          `${s.service} (${clock(s.start)})`,
                                      )
                                      .join(" · ")}
                                  </span>
                                ) : null;
                              })}
                            </span>
                          </label>
                        ))}
                      </fieldset>
                    ) : (
                      <fieldset className="mt-5 space-y-3">
                        <legend className="mb-3 text-sm font-semibold">
                          Pilih sesi secara khusus
                        </legend>
                        {["MOI", "Tamsir"]
                          .filter(
                            (location) =>
                              !week.location || week.location === location,
                          )
                          .map((location) => (
                            <div key={location}>
                              <p className="mb-2 text-sm font-bold">
                                {location}
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2">
                                {SERVICE_RULES.filter(
                                  (s) => s.location === location,
                                ).map((s) => (
                                  <label
                                    key={serviceKey(s)}
                                    className="flex items-center gap-2 rounded-xl border p-3"
                                  >
                                    <input
                                      type="checkbox"
                                      aria-label={`Minggu ke-${ordinal}: ${location} ${s.service}`}
                                      checked={week.services.includes(
                                        serviceKey(s),
                                      )}
                                      onChange={(e) =>
                                        weekUpdate(date, {
                                          ...week,
                                          services: e.target.checked
                                            ? [...week.services, serviceKey(s)]
                                            : week.services.filter(
                                                (x) => x !== serviceKey(s),
                                              ),
                                        })
                                      }
                                    />
                                    {s.service}
                                    <span className="ml-auto text-xs text-slate-500">
                                      {clock(s.start)}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          ))}
                      </fieldset>
                    )}
                    {!week.custom && (
                      <p className="mt-3 text-xs text-slate-500">
                        Boleh pilih lebih dari satu waktu.
                      </p>
                    )}
                    <button
                      className="mt-4 text-sm font-medium text-blue-700 underline underline-offset-4"
                      type="button"
                      onClick={() =>
                        weekUpdate(
                          date,
                          week.custom
                            ? { ...week, custom: false, bands: [] }
                            : {
                                ...week,
                                custom: true,
                                services: services.map(serviceKey),
                              },
                        )
                      }
                    >
                      {week.custom
                        ? "Kembali ke Pagi / Siang / Sore"
                        : "Pilih sesi secara khusus"}
                    </button>
                    <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                      <b>Hanya bisa di:</b>{" "}
                      {services.length
                        ? services
                            .map((s) => `${s.location} ${s.service}`)
                            .join(", ")
                        : "Pilih waktu atau sesi terlebih dahulu."}
                    </div>
                  </>
                )}
              </section>
            );
          })}
        {draft.kind && (
          <section className={card}>
            <label className="block space-y-2 font-semibold">
              Catatan (opsional)
              <textarea
                rows={3}
                maxLength={500}
                value={draft.note}
                onChange={(e) => update({ note: e.target.value })}
                placeholder="Tambahkan keterangan bila perlu."
              />
            </label>
            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}
            {saved && (
              <p
                role="status"
                className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
              >
                {simulation
                  ? "Simulasi berhasil disimpan."
                  : "Pengajuan berhasil disimpan."}{" "}
                <a
                  className="font-semibold underline"
                  href={simulation ? "#riwayat-simulasi" : "#riwayat-pengajuan"}
                >
                  {simulation
                    ? "Lihat riwayat simulasi"
                    : "Lihat riwayat pengajuan"}
                </a>
                .
              </p>
            )}
            <Button className="mt-5 w-full" type="submit" disabled={busy}>
              <Check size={17} />
              {busy
                ? "Menyimpan…"
                : simulation
                  ? "Coba Simpan Pengajuan"
                  : "Simpan Pengajuan"}
            </Button>
            <p className="mt-3 text-center text-xs text-slate-500">
              {simulation
                ? "Simulasi saja. Tidak dikirim ke database atau jadwal live."
                : "Semua pilihan Minggu disimpan sekaligus dalam satu pengajuan."}
            </p>
          </section>
        )}
      </form>
      <aside
        className={`${card} min-w-0 lg:sticky lg:top-5`}
        aria-label="Ringkasan pengajuan"
      >
        <h2 className="font-bold">Ringkasan {memberName}</h2>
        <p className="mt-1 text-sm text-slate-500">{monthText(draft.month)}</p>
        <div className="my-4 border-t" />
        {!draft.kind ? (
          <p className="text-sm text-slate-500">
            Pilih jenis pengajuan untuk mulai.
          </p>
        ) : (
          <>
            <p className="text-sm font-semibold text-blue-700">
              {kindText[draft.kind === "month_off" ? "month_off" : "weekly"]}
            </p>
            {draft.kind === "month_off" ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                OFF untuk seluruh pelayanan di {monthText(draft.month)}. Catatan
                boleh dikosongkan.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {!picked.length && (
                  <p className="text-sm text-slate-500">
                    Belum memilih Minggu.
                  </p>
                )}
                {picked.map((date) => (
                  <div
                    key={date}
                    className="rounded-xl bg-slate-50 p-3 text-sm"
                  >
                    <b>Minggu ke-{dates.indexOf(date) + 1}</b>
                    <p className="mt-1 text-xs text-slate-500">
                      {dateText(date)}
                    </p>
                    {draft.weeks[date].mode === "off" ? (
                      <p className="mt-2 font-semibold text-rose-700">
                        OFF seharian
                      </p>
                    ) : (
                      <>
                        <p className="mt-3 flex items-center gap-2 text-xs">
                          <MapPin size={13} />
                          {draft.weeks[date].location || "MOI & Tamsir"}
                        </p>
                        <p className="mt-2 flex items-center gap-2 text-xs">
                          <Clock3 size={13} />
                          {draft.weeks[date].custom
                            ? "Sesi khusus"
                            : BANDS.filter((b) =>
                                draft.weeks[date].bands.includes(b.id),
                              )
                                .map((b) => b.label)
                                .join(" + ") || "Belum pilih waktu"}
                        </p>
                        <ul className="mt-3 space-y-1 text-xs text-slate-600">
                          {selectedServices(draft.weeks[date]).map((s) => (
                            <li key={serviceKey(s)}>
                              {s.location} {s.service} · {clock(s.start)}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
            {draft.note && (
              <p className="mt-4 whitespace-pre-wrap break-words text-sm text-slate-600">
                Catatan: {draft.note}
              </p>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
