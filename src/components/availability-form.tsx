"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { api, Card, Modal } from "./dashboard";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SERVICE_RULES } from "@/lib/scheduler";
type Data = Record<string, any>;
type Period = "month" | "week" | "session";
const key = (x: { location: string; service: string }) =>
  x.location + "|" + x.service;
const monthNow = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  return (
    parts.find((x) => x.type === "year")!.value +
    "-" +
    parts.find((x) => x.type === "month")!.value
  );
};
const sunday = (day: string) => new Date(day + "T12:00:00Z").getUTCDay() === 0;
const dateText = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
export function AvailabilityForm({
  data,
  exchanges,
  reload,
}: {
  data: Data;
  exchanges: Data;
  reload: () => Promise<void>;
}) {
  const [kind, setKind] = useState("services");
  const [period, setPeriod] = useState<Period>("month");
  const [intent, setIntent] = useState("only");
  const [month, setMonth] = useState(monthNow);
  const [location, setLocation] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [dates, setDates] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [lock, setLock] = useState("");
  const [blocked, setBlocked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const monthly =
    kind === "month_off" || (kind === "services" && period === "month");
  const multiple = kind === "day" || (kind === "services" && period === "week");
  const visible = SERVICE_RULES.filter(
    (x) => !location || x.location === location,
  );
  const groups = ["Tamsir", "MOI"].filter((x) => !location || x === location);
  function fail(e: any) {
    setError(e.message);
    if (e.code === "SCHEDULE_MONTH_LOCKED") {
      setLock(e.month || month);
      setBlocked(e.blockedDates || []);
    }
  }
  function addDate() {
    if (!date) {
      setError("Pilih tanggal terlebih dahulu.");
      return;
    }
    if (kind === "services" && period === "week" && !sunday(date)) {
      setError("Pilih tanggal hari Minggu.");
      return;
    }
    setDates([...new Set([...dates, date])].sort());
    setDate("");
    setError("");
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const picked = [
        ...new Set([...(multiple ? dates : []), ...(date ? [date] : [])]),
      ].sort();
      if (!monthly && !picked.length) throw Error("Pilih tanggal pengajuan.");
      const months = monthly ? [month] : picked.map((x) => x.slice(0, 7));
      const locked = months.find((x) =>
        (exchanges.lockedMonths || []).includes(x),
      );
      if (kind !== "exchange" && locked) {
        setLock(locked);
        return;
      }
      if (kind === "services") {
        const services = visible
          .filter((x) => selected.includes(key(x)))
          .map(({ location, service }) => ({ location, service }));
        if (!services.length)
          throw Error("Pilih minimal satu sesi di lokasi yang dipilih.");
        if (period === "week" && picked.some((x) => !sunday(x)))
          throw Error("Per Minggu hanya untuk tanggal hari Minggu.");
        await api("service-rules", {
          period,
          intent,
          location,
          services,
          note,
          ...(monthly ? { month } : { dates: picked }),
        });
        setMessage(
          intent === "prefer"
            ? "Preferensi tersimpan untuk seluruh tanggal dan sesi yang dipilih. Penugasan akan diusahakan dan tetap mengikuti approval Evan."
            : "Ketersediaan tersimpan. Batas sesi berlaku pada seluruh periode yang dipilih.",
        );
      } else if (kind === "day") {
        await api("leave-dates", { dates: picked, note });
        setMessage("Seluruh tanggal izin tersimpan.");
      } else if (kind === "month_off") {
        await api("availability", { kind: "month_off", month, note });
        setMessage("OFF satu bulan tersimpan.");
      } else {
        if (!note.trim()) throw Error("Isi rekan dan rincian pertukaran.");
        await api("exchanges", { date: picked[0], note });
        setMessage(
          "Request tukar tersimpan. Jadwal resmi mengikuti approval Evan.",
        );
      }
      setDates([]);
      setDate("");
      setNote("");
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Card className="mx-auto max-w-3xl">
        <h2 className="text-lg font-bold">Ketersediaan, Izin & Preferensi</h2>
        <p className="mt-2 text-sm text-slate-500">
          Pilih jenis pengajuan dan periode dalam satu form.
        </p>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="block space-y-2">
            Jenis Pengajuan
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setDates([]);
                setDate("");
                setError("");
                setMessage("");
              }}
            >
              <option value="services">Pilihan Ibadah</option>
              <option value="day">Izin Seharian</option>
              <option value="month_off">OFF Satu Bulan</option>
              <option value="exchange">Request Tukar Jadwal</option>
            </select>
          </label>
          {kind === "services" && (
            <>
              <label className="block space-y-2">
                Jenis Pilihan
                <select
                  value={intent}
                  onChange={(e) => setIntent(e.target.value)}
                >
                  <option value="only">Hanya bisa sesi yang dipilih</option>
                  <option value="prefer">
                    Utamakan sesi yang dipilih (preferensi)
                  </option>
                  <option value="unavailable">
                    Tidak bisa sesi yang dipilih
                  </option>
                </select>
              </label>
              <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">
                {intent === "only"
                  ? "Batas wajib: kamu hanya dapat dijadwalkan di lokasi dan sesi yang dipilih. Izin dan batasan lain tetap berlaku."
                  : intent === "prefer"
                    ? "Preferensi akan diusahakan. Kamu tetap dapat dijadwalkan di sesi lain yang sesuai ketersediaan."
                    : "Kamu tidak dapat dijadwalkan di sesi yang dipilih; sesi lain tetap mengikuti ketersediaanmu."}
              </p>
              <label className="block space-y-2">
                Periode
                <select
                  value={period}
                  onChange={(e) => {
                    const next = e.target.value as Period;
                    setPeriod(next);
                    setDates([]);
                    setDate("");
                    if (next === "session") setSelected(selected.slice(0, 1));
                    setError("");
                  }}
                >
                  <option value="month">Per Bulan</option>
                  <option value="week">
                    Per Minggu (pilih tanggal Minggu)
                  </option>
                  <option value="session">
                    Per Sesi (satu tanggal dan satu sesi)
                  </option>
                </select>
              </label>
            </>
          )}
          {monthly ? (
            <label className="block space-y-2">
              Bulan
              <Input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                required
              />
            </label>
          ) : (
            <div className="space-y-3">
              <label className="block space-y-2">
                {kind === "day"
                  ? "Tanggal Izin"
                  : kind === "exchange"
                    ? "Tanggal Tukar"
                    : period === "week"
                      ? "Tanggal Minggu"
                      : "Tanggal Ibadah"}
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required={!multiple || !dates.length}
                />
              </label>
              {multiple && (
                <>
                  <p className="text-sm text-slate-500">
                    {kind === "services"
                      ? "Pilih satu atau beberapa tanggal Minggu. Semua sesi terpilih berlaku untuk setiap tanggal tersebut."
                      : "Tambahkan satu atau beberapa tanggal izin."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {dates.map((day) => (
                      <Button
                        type="button"
                        variant="outline"
                        key={day}
                        aria-label={"Hapus tanggal " + day}
                        onClick={() => setDates(dates.filter((x) => x !== day))}
                      >
                        {dateText(day)}
                        <X size={14} />
                      </Button>
                    ))}
                  </div>
                  <Button type="button" variant="outline" onClick={addDate}>
                    <Plus size={16} />
                    Tambah Tanggal
                  </Button>
                </>
              )}
            </div>
          )}
          {kind === "services" && (
            <>
              <label className="block space-y-2">
                Lokasi Ibadah
                <select
                  value={location}
                  onChange={(e) => {
                    const next = e.target.value;
                    setLocation(next);
                    setSelected(
                      selected.filter((x) => !next || x.startsWith(next + "|")),
                    );
                  }}
                >
                  <option value="">Semua Lokasi</option>
                  <option>Tamsir</option>
                  <option>MOI</option>
                </select>
              </label>
              <div className="space-y-4 rounded-xl bg-blue-50 p-4">
                {groups.map((group) => (
                  <fieldset key={group}>
                    <legend className="mb-2 font-semibold">{group}</legend>
                    <div className="flex flex-wrap gap-2">
                      {visible
                        .filter((x) => x.location === group)
                        .map((rule) => (
                          <label
                            key={key(rule)}
                            className="flex cursor-pointer items-center gap-2 rounded-lg border border-blue-100 bg-white p-3"
                          >
                            <input
                              type={period === "session" ? "radio" : "checkbox"}
                              name={period === "session" ? "ibadah" : undefined}
                              aria-label={group + " " + rule.service}
                              checked={selected.includes(key(rule))}
                              onChange={(e) =>
                                setSelected(
                                  period === "session"
                                    ? [key(rule)]
                                    : e.target.checked
                                      ? [...selected, key(rule)]
                                      : selected.filter((x) => x !== key(rule)),
                                )
                              }
                            />
                            {rule.service}
                            <span className="text-xs text-slate-500">
                              {String(Math.floor(rule.start / 60)).padStart(
                                2,
                                "0",
                              )}
                              :{String(rule.start % 60).padStart(2, "0")}
                            </span>
                          </label>
                        ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </>
          )}
          <label className="block space-y-2">
            {kind === "exchange" ? "Rincian pertukaran" : "Catatan (opsional)"}
            <textarea
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required={kind === "exchange"}
            />
          </label>
          <Button className="w-full" disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan Pengajuan"}
          </Button>
        </form>
      </Card>
      {error && (
        <p
          role="alert"
          className="my-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="my-4 text-sm text-blue-700">
          {message}
        </p>
      )}
      <h2 className="my-5 text-lg font-bold">Riwayat Ketersediaan & Izin</h2>
      <Card>
        {!(data.leaves || []).length &&
          !(data.requests || []).length &&
          !(exchanges.records || []).length && (
            <p className="text-sm text-slate-500">Belum ada pengajuan.</p>
          )}
        {(data.leaves || []).map((entry: Data) => (
          <div
            key={entry.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm"
          >
            <div>
              <b>{entry.day ? dateText(entry.day) : entry.month}</b> ·{" "}
              {entry.kind === "day"
                ? "Izin Seharian"
                : entry.kind === "month_off"
                  ? "OFF Satu Bulan"
                  : "Hanya Bisa Ibadah Tertentu"}{" "}
              · Tercatat
              {entry.services_json && entry.services_json !== "[]" && (
                <p className="mt-1 text-slate-500">
                  {JSON.parse(entry.services_json)
                    .map((x: Data) => x.location + " " + x.service)
                    .join(", ")}
                </p>
              )}
              {entry.note && <p>{entry.note}</p>}
            </div>
            <div className="flex gap-2">
              {["month_services", "day_services"].includes(entry.kind) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setKind("services");
                    setIntent("only");
                    setPeriod(
                      entry.kind === "month_services"
                        ? "month"
                        : sunday(entry.day)
                          ? "week"
                          : "session",
                    );
                    setMonth(entry.month || entry.day.slice(0, 7));
                    setDates(entry.day && sunday(entry.day) ? [entry.day] : []);
                    setDate(entry.day && !sunday(entry.day) ? entry.day : "");
                    setLocation("");
                    setSelected(JSON.parse(entry.services_json).map(key));
                    setNote(entry.note || "");
                    setError("");
                    setMessage("");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Ubah
                </Button>
              )}
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await api("delete", { kind: "availability", id: entry.id });
                    await reload();
                  } catch (e) {
                    fail(e);
                  }
                }}
              >
                Hapus
              </Button>
            </div>
          </div>
        ))}
        {(data.requests || []).map((entry: Data) => (
          <div
            key={"r" + entry.id}
            className="flex justify-between gap-3 border-b py-3 text-sm"
          >
            <p>
              {dateText(entry.day)} · {entry.location} {entry.service} ·
              Preferensi diusahakan · {entry.note}
            </p>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await api("delete", { kind: "request", id: entry.id });
                  await reload();
                } catch (e) {
                  fail(e);
                }
              }}
            >
              Hapus
            </Button>
          </div>
        ))}
        {(exchanges.records || [])
          .filter((entry: Data) => entry.member === data.user)
          .map((entry: Data) => (
            <p key={"e" + entry.id} className="border-b py-3 text-sm">
              {dateText(entry.day)} · Request Tukar · {entry.note} · Tercatat
            </p>
          ))}
      </Card>
      {lock && (
        <Modal title="Jadwal Sudah Dibuat" close={() => setLock("")}>
          <p>
            Jadwal bulan {lock} sudah dibuat. Izin, ketersediaan, dan preferensi
            untuk periode ini dikunci. Jika berhalangan, ajukan request tukar
            kepada Emen.
          </p>
          {!!blocked.length && (
            <p className="my-4">
              Tanggal dikunci: {blocked.map(dateText).join(", ")}
            </p>
          )}
          <Button onClick={() => setLock("")}>Mengerti</Button>
        </Modal>
      )}
    </>
  );
}
