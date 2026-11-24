"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarDays, ClipboardList, Plus, X } from "lucide-react";
import { api, Card, Modal } from "./dashboard";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SERVICE_RULES } from "@/lib/scheduler";
const schema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  location: z.string(),
  service: z.string(),
  status: z.enum(["yes", "limited", "no"]),
});
const requestSchema = z.object({
  type: z.enum([
    "day",
    "month_off",
    "month_services",
    "exchange",
    "preference",
  ]),
  note: z.string().max(500),
  date: z.string(),
  month: z.string(),
});
type Data = Record<string, any>;
const all = SERVICE_RULES.map((x) => ({
  location: x.location,
  service: x.service,
}));
const key = (x: { location: string; service: string }) =>
  x.location + "|" + x.service;
export function AvailabilityForm({
  data,
  exchanges,
  reload,
}: {
  data: Data;
  exchanges: Data;
  reload: () => Promise<void>;
}) {
  const [tab, setTab] = useState("availability"),
    [selected, setSelected] = useState<string[]>([]),
    [dates, setDates] = useState<string[]>([]),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [lock, setLock] = useState(""),
    [blocked, setBlocked] = useState<string[]>([]);
  const todayMonth = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  const monthDefault = /^\d{4}-\d{2}$/.test(todayMonth)
    ? todayMonth
    : todayMonth.split("/").reverse().join("-");
  const form = useForm<z.infer<typeof schema>>({
      resolver: zodResolver(schema),
      defaultValues: {
        month: monthDefault,
        location: "",
        service: "",
        status: "yes",
      },
    }),
    request = useForm<z.infer<typeof requestSchema>>({
      resolver: zodResolver(requestSchema),
      defaultValues: { type: "day", note: "", date: "", month: monthDefault },
    });
  const status = form.watch("status"),
    loc = form.watch("location"),
    type = request.watch("type");
  function check(month: string) {
    if (exchanges.lockedMonths.includes(month)) {
      setLock(month);
      return true;
    }
    return false;
  }
  function fail(e: any) {
    setError(e.message);
    if (e.code === "SCHEDULE_MONTH_LOCKED") {
      setLock(e.month || form.getValues("month"));
      setBlocked(e.blockedDates || []);
    }
  }
  const choices = (
    <div className="mt-3 space-y-3 rounded-xl bg-blue-50 p-3">
      {["MOI", "Tamsir"].map((location) => (
        <fieldset key={location}>
          <legend className="mb-2 font-semibold">{location}</legend>
          <div className="flex flex-wrap gap-2">
            {SERVICE_RULES.filter((x) => x.location === location).map((x) => (
              <label
                key={key(x)}
                className="flex items-center gap-2 rounded-lg border border-blue-100 bg-white p-2"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(key(x))}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, key(x)]
                        : selected.filter((s) => s !== key(x)),
                    )
                  }
                />
                {x.service}{" "}
                <small className="text-slate-500">
                  {String(Math.floor(x.start / 60)).padStart(2, "0")}:
                  {String(x.start % 60).padStart(2, "0")}
                </small>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
  async function monthly(
    month: string,
    services: Array<{ location: string; service: string }>,
    note = "",
  ) {
    const existing = (data.leaves || []).find(
      (x: Data) => x.kind === "month_services" && x.month === month,
    );
    await api("availability", {
      kind: "month_services",
      month,
      services,
      note,
      ...(existing ? { id: existing.id } : {}),
    });
  }
  return (
    <>
      <section className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50 p-2 shadow-sm">
        <div
          role="tablist"
          className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-blue-100 bg-white p-1.5"
        >
          <Button
            role="tab"
            aria-selected={tab === "availability"}
            variant={tab === "availability" ? "default" : "ghost"}
            onClick={() => setTab("availability")}
          >
            <CalendarDays size={18} /> Ketersediaan
          </Button>
          <Button
            role="tab"
            aria-selected={tab === "request"}
            variant={tab === "request" ? "default" : "ghost"}
            onClick={() => setTab("request")}
          >
            <ClipboardList size={18} /> Izin / Request
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <section
            className={
              (tab !== "availability" ? "hidden md:flex " : "") +
              "flex flex-col rounded-2xl border border-blue-100 bg-white/60 p-4"
            }
          >
            <p className="mb-4 text-sm">
              Atur ketersediaan Anda untuk penugasan.
            </p>
            <form
              className="flex flex-1 flex-col gap-3"
              onSubmit={form.handleSubmit(async (values) => {
                setError("");
                setMessage("");
                if (check(values.month)) return;
                try {
                  const scope = all.filter(
                    (x) =>
                      (!values.location || x.location === values.location) &&
                      (!values.service || x.service === values.service),
                  );
                  const services =
                    values.status === "limited"
                      ? all.filter((x) => selected.includes(key(x)))
                      : values.status === "yes"
                        ? scope
                        : all.filter(
                            (x) => !scope.some((s) => key(x) === key(s)),
                          );
                  if (!services.length && values.status === "limited")
                    throw Error("Pilih minimal satu ibadah.");
                  if (!services.length)
                    await api("availability", {
                      kind: "month_off",
                      month: values.month,
                    });
                  else await monthly(values.month, services);
                  await reload();
                  setMessage("Ketersediaan tersimpan.");
                } catch (e) {
                  fail(e);
                }
              }, () => setError("Periksa bulan dan isian form sebelum menyimpan."))}
            >
              <label className="block">
                Bulan
                <Input
                  type="month"
                  {...form.register("month", {
                    onChange: (e) => check(e.target.value),
                  })}
                />
              </label>
              <label className="block">
                Lokasi Ibadah
                <select {...form.register("location",{onChange:()=>form.setValue("service","")})}>
                  <option value="">Semua Lokasi</option>
                  <option>MOI</option>
                  <option>Tamsir</option>
                </select>
              </label>
              <label className="block">
                Sesi Ibadah
                <select {...form.register("service")}>
                  <option value="">Semua Sesi</option>
                  {[
                    ...new Set(
                      SERVICE_RULES.filter(
                        (x) => !loc || x.location === loc,
                      ).map((x) => x.service),
                    ),
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <fieldset>
                <legend className="mb-2 text-sm">Ketersediaan</legend>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ["yes", "Bisa"],
                    ["limited", "Terbatas"],
                    ["no", "Tidak Bisa"],
                  ].map(([v, l]) => (
                    <label
                      key={v}
                      className={
                        "cursor-pointer rounded-xl border p-2 text-center text-sm " +
                        (status === v
                          ? v === "yes"
                            ? "border-green-200 bg-green-100 text-green-800"
                            : "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-white")
                      }
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        value={v}
                        {...form.register("status")}
                      />
                      {l}
                    </label>
                  ))}
                </div>
              </fieldset>
              {status === "limited" && choices}
              <Button className="mt-auto w-full" disabled={form.formState.isSubmitting}>
                Simpan Ketersediaan
              </Button>
            </form>
          </section>
          <section
            className={
              (tab !== "request" ? "hidden md:flex " : "") +
              "flex flex-col rounded-2xl border border-blue-100 bg-white/60 p-4"
            }
          >
            <p className="mb-4 text-sm">Ajukan izin / request penugasan.</p>
            <form
              className="flex flex-1 flex-col gap-3"
              onSubmit={request.handleSubmit(async (values) => {
                setError("");
                setMessage("");
                try {
                  const picked = [
                    ...new Set([
                      ...dates,
                      ...(values.date ? [values.date] : []),
                    ]),
                  ];
                  if (values.type === "day") {
                    if (!picked.length) throw Error("Tambahkan tanggal izin.");
                    await api("leave-dates", {
                      dates: picked,
                      note: values.note,
                    });
                  } else if (values.type === "month_off") {
                    await api("availability", {
                      kind: "month_off",
                      month: values.month,
                      note: values.note,
                    });
                  } else if (values.type === "month_services") {
                    if (!selected.length)
                      throw Error("Pilih minimal satu ibadah.");
                    await monthly(
                      values.month,
                      all.filter((x) => selected.includes(key(x))),
                      values.note,
                    );
                  } else {
                    if (picked.length !== 1)
                      throw Error("Pilih satu tanggal untuk request ini.");
                    if (values.type === "exchange") {
                      if (!values.note.trim())
                        throw Error("Isi rekan dan rincian pertukaran.");
                      await api("exchanges", {
                        date: picked[0],
                        note: values.note,
                      });
                    } else {
                      if (selected.length !== 1)
                        throw Error("Pilih satu ibadah yang diinginkan.");
                      const [location, service] = selected[0].split("|");
                      await api("request", {
                        date: picked[0],
                        location,
                        service,
                        note: values.note,
                      });
                    }
                  }
                  setDates([]);
                  request.setValue("date", "");
                  request.setValue("note", "");
                  await reload();
                  setMessage(
                    "Request tersimpan. Jadwal resmi mengikuti approval Evan.",
                  );
                } catch (e) {
                  fail(e);
                }
              }, () => setError("Periksa bulan dan isian form sebelum menyimpan."))}
            >
              <label className="block">
                Jenis Request
                <select {...request.register("type")}>
                  <option value="day">Izin Seharian</option>
                  <option value="month_off">OFF Satu Bulan</option>
                  <option value="month_services">
                    Hanya Bisa Ibadah Tertentu
                  </option>
                  <option value="exchange">Request Tukar Jadwal</option>
                  <option value="preference">Preferensi Ibadah</option>
                </select>
              </label>
              {["month_off", "month_services"].includes(type) ? (
                <label className="block">
                  Bulan
                  <Input
                    type="month"
                    {...request.register("month", {
                      onChange: (e) => check(e.target.value),
                    })}
                  />
                </label>
              ) : (
                <div>
                  <label className="block">
                    Tanggal Izin
                    <Input
                      type="date"
                      {...request.register("date", {
                        onChange: (e) => {
                          if (type !== "exchange")
                            check(e.target.value.slice(0, 7));
                        },
                      })}
                    />
                  </label>
                  <div className="my-2 flex flex-wrap gap-2">
                    {dates.map((d) => (
                      <Button
                        key={d}
                        type="button"
                        variant="outline"
                        onClick={() => setDates(dates.filter((x) => x !== d))}
                      >
                        {d}
                        <X size={12} />
                      </Button>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      const date = request.getValues("date");
                      if (date && !dates.includes(date)) {
                        setDates([...dates, date].sort());
                        request.setValue("date", "");
                      }
                    }}
                  >
                    <Plus size={16} /> Tambah Tanggal
                  </Button>
                </div>
              )}
              {["month_services", "preference"].includes(type) && choices}
              <label className="block">
                Catatan (opsional)
                <textarea
                  {...request.register("note")}
                  maxLength={500}
                  rows={3}
                />
              </label>
              <Button
                className="mt-auto w-full"
                disabled={request.formState.isSubmitting}
              >
                Ajukan Request
              </Button>
            </form>
          </section>
        </div>
      </section>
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
        {(data.leaves || []).map((x: Data) => (
          <div
            key={x.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm"
          >
            <div>
              <b>{x.day || x.month}</b> ·{" "}
              {x.kind === "day"
                ? "Izin Seharian"
                : x.kind === "month_off"
                  ? "OFF Satu Bulan"
                  : "Hanya Bisa Ibadah Tertentu"}{" "}
              · Tercatat
              {x.services_json && x.services_json !== "[]" && (
                <p className="mt-1 text-slate-500">
                  {JSON.parse(x.services_json)
                    .map((s: Data) => s.location + " " + s.service)
                    .join(", ")}
                </p>
              )}
              {x.note && <p>{x.note}</p>}
            </div>
            <div className="flex gap-2">
              {x.kind === "month_services" && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setTab("request");
                    request.setValue("type", "month_services");
                    request.setValue("month", x.month);
                    setSelected(JSON.parse(x.services_json).map(key));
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
                    await api("delete", { kind: "availability", id: x.id });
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
        {(data.requests || []).map((x: Data) => (
          <div
            key={"r" + x.id}
            className="flex justify-between gap-3 border-b py-3 text-sm"
          >
            <p>
              {x.day} · {x.location} {x.service} · Preferensi diusahakan ·{" "}
              {x.note}
            </p>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await api("delete", { kind: "request", id: x.id });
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
          .filter((x: Data) => x.member === data.user)
          .map((x: Data) => (
            <p key={"e" + x.id} className="border-b py-3 text-sm">
              {x.day} · Request Tukar · {x.note} · Tercatat
            </p>
          ))}
      </Card>
      {lock && (
        <Modal title="Jadwal Sudah Dibuat" close={() => setLock("")}>
          <p>
            Jadwal untuk bulan{" "}
            {new Date(lock + "-01T12:00:00").toLocaleDateString("id-ID", {
              month: "long",
              year: "numeric",
            })}{" "}
            sudah dibuat. Anda tidak dapat lagi mengajukan izin atau mengubah
            ketersediaan untuk periode tersebut.
          </p>
          <p className="my-4">
            Jika berhalangan hadir, silakan mencari anggota lain yang bersedia
            bertukar jadwal, lalu ajukan permintaan perubahan jadwal kepada
            Emen.
          </p>
          {!!blocked.length && (
            <p className="mb-4">Tanggal diblokir: {blocked.join(", ")}</p>
          )}
          <Button onClick={() => setLock("")}>Mengerti</Button>
        </Modal>
      )}
    </>
  );
}
