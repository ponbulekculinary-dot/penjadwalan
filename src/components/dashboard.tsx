"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useState, useRef } from "react";
import { signOut } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Camera,
  Home,
  CalendarDays,
  Wallet,
  UserRound,
  LogOut,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { AvailabilityForm } from "./availability-form";
import {
  SERVICE_RULES,
  swapAssignments,
  rotateAssignments,
  type Slot,
} from "@/lib/scheduler";
type Data = Record<string, any>;
const currency = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
const clock = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export async function api(path: string, data?: unknown) {
  const r = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const value = await r.json();
  if (!r.ok) {
    const e = Object.assign(
      new Error(value.error || "Permintaan gagal"),
      value,
    );
    throw e;
  }
  return value;
}
export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={
        "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm " +
        className
      }
    >
      {children}
    </section>
  );
}
const monthNow = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .replace(/^(\d{2})\/(\d{4})$/, "$2-$1");
export function Dashboard({
  member,
  loginId,
}: {
  member: string;
  loginId: string;
}) {
  const requestCount = useRef(0),
    reminderChecked = useRef(false);
  const manager = ["EMEN", "EVAN"].includes(member),
    [view, setView] = useState("home"),
    [month, setMonth] = useState(monthNow),
    [data, setData] = useState<Data>({}),
    [schedule, setSchedule] = useState<Data>({}),
    [dues, setDues] = useState<Data>({ members: [], records: [] }),
    [exchanges, setExchanges] = useState<Data>({
      records: [],
      lockedMonths: [],
    }),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [reminder, setReminder] = useState(false),
    [reminded, setReminded] = useState(false),
    [notice, setNotice] = useState("");
  const [teamTab, setTeamTab] = useState("recap"),
    [mode, setMode] = useState("list"),
    [source, setSource] = useState("published"),
    [location, setLocation] = useState(""),
    [service, setService] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<number[]>([]),
    [edit, setEdit] = useState<number | null>(null),
    [replacement, setReplacement] = useState(""),
    [preview, setPreview] = useState<Slot[] | null>(null),
    [members, setMembers] = useState<Data[]>([]),
    [cashEdit, setCashEdit] = useState(""),
    [periods, setPeriods] = useState<string[]>([]),
    [period, setPeriod] = useState(""),
    [cashFilter, setCashFilter] = useState("all"),
    [cashSort, setCashSort] = useState(false),
    [busy, setBusy] = useState(false);
  async function reload() {
    const request = ++requestCount.current;
    setLoading(true);
    setError("");
    try {
      const [a, b, c, d] = await Promise.all([
        api("state"),
        api("schedule?month=" + month),
        api("dues"),
        api("exchanges"),
      ]);
      if (request !== requestCount.current) return;
      setData(a);
      setSchedule(b);
      setDues(c);
      setExchanges(d);
      if (member === "EMEN")
        setMembers((await api("generation-members")).members);
      if (!reminderChecked.current) {
        reminderChecked.current = true;
        let seen = false;
        try {
          seen = sessionStorage.getItem("frame-reminder:" + loginId) === "seen";
        } catch {}
        const hasDues = c.records.some(
          (r: Data) => r.member === member && r.status === "unpaid",
        );
        setReminder(hasDues && !seen);
        if (hasDues)
          try {
            sessionStorage.setItem("frame-reminder:" + loginId, "seen");
          } catch {}
        setReminded(true);
      }
    } catch (e) {
      if (request === requestCount.current) setError((e as Error).message);
    } finally {
      if (request === requestCount.current) setLoading(false);
    }
  }
  useEffect(() => {
    void reload();
  }, [month]);
  async function act(action: string, extra: Data = {}) {
    setBusy(true);
    setError("");
    try {
      await api("schedule/" + action, {
        month,
        revision: schedule.revision,
        availabilityRevision: schedule.availabilityRevision,
        ...extra,
      });
      setSelected([]);
      setEdit(null);
      setPreview(null);
      await reload();
      setNotice("Perubahan tersimpan. Jadwal resmi mengikuti keputusan Evan.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const unpaid = (name: string) =>
    (dues.records || [])
      .filter((x: Data) => x.member === name && x.status === "unpaid")
      .map((x: Data) => x.month)
      .sort();
  const own: Slot[] = (schedule.published || []).filter(
      (x: Slot) => x.member === member,
    ),
    slots: Slot[] =
      (source === "draft"
        ? schedule.draft || schedule.published
        : schedule.published) || [],
    filtered = slots
      .map((x, i) => ({ x, i }))
      .filter(
        ({ x }) =>
          (!location || x.location === location) &&
          (!service || x.service === service) &&
          (!search || x.member?.toLowerCase().includes(search.toLowerCase())),
      );
  const menus = [
    ["home", "Beranda"],
    ["personal", "Jadwal Saya"],
    ["availability", "Ketersediaan & Izin"],
    ["cash", "Uang Kas Saya"],
    ["account", "Akun"],
    ...(manager
      ? [
          ["team", "Jadwal Seluruh Tim"],
          [
            member === "EMEN" ? "generate" : "approval",
            member === "EMEN" ? "Generate Jadwal" : "Approve Jadwal",
          ],
        ]
      : []),
    ...(member === "BOWO" ? [["cash-admin", "Kelola Uang Kas Anggota"]] : []),
  ];
  const personalFiltered = own.filter(
    (x) =>
      (!location || x.location === location) &&
      (!service || x.service === service),
  );
  const next = own
    .filter(
      (x) =>
        x.date >=
        new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)[0];
  const controls = (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <Button
        variant="outline"
        aria-label="Bulan sebelumnya"
        onClick={() => shiftMonth(-1)}
      >
        <ArrowLeft size={16} />
      </Button>
      <label>
        Bulan
        <Input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </label>
      <Button
        variant="outline"
        aria-label="Bulan berikutnya"
        onClick={() => shiftMonth(1)}
      >
        <ArrowRight size={16} />
      </Button>
      <label>
        Lokasi
        <select value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Semua Lokasi</option>
          <option>MOI</option>
          <option>Tamsir</option>
        </select>
      </label>
      <label>
        Sesi
        <select value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">Semua Sesi</option>
          {["IR 1", "IR 2", "IR 3", "IR 4"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
    </div>
  );
  function shiftMonth(n: number) {
    const d = new Date(month + "-01T12:00:00");
    d.setMonth(d.getMonth() + n);
    setMonth(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
  }
  function totals(name: string) {
    const rows = slots.filter((s) => s.member === name);
    return { count: rows.length, pk: rows.reduce((a, x) => a + x.amount, 0) };
  }
  function table(rows: Array<{ x: Slot; i: number }>, personal = false) {
    return (
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table>
          <thead>
            <tr>
              {!personal &&
                member === "EMEN" &&
                schedule.status === "draft" &&
                source === "draft" && <th>Pilih</th>}
              <th>Tanggal</th>
              <th>Lokasi / sesi</th>
              <th>Jam</th>
              <th>Posisi</th>
              <th>{personal ? "Tim" : "Petugas"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ x, i }) => (
              <tr key={i}>
                {!personal &&
                  member === "EMEN" &&
                  schedule.status === "draft" &&
                  source === "draft" && (
                    <td>
                      <input
                        aria-label={"Pilih penugasan " + i}
                        type="checkbox"
                        checked={selected.includes(i)}
                        onChange={(e) => {
                          setSelected(
                            e.target.checked
                              ? [...selected, i]
                              : selected.filter((n) => n !== i),
                          );
                          setPreview(null);
                        }}
                      />
                    </td>
                  )}
                <td>{x.date}</td>
                <td>
                  {x.location} · {x.service}
                </td>
                <td>
                  {clock(x.start)}–{clock(x.end)}
                </td>
                <td>{x.role}</td>
                <td>
                  {personal ? (
                    <details>
                      <summary>Lihat tim</summary>
                      {(manager ? schedule.published : schedule.teammates || [])
                        .filter(
                          (s: Slot) =>
                            s.date === x.date &&
                            s.location === x.location &&
                            s.service === x.service,
                        )
                        .map((s: Slot) => (
                          <p key={s.role}>
                            {s.member} · {s.role}
                          </p>
                        ))}
                    </details>
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setEdit(i);
                        setReplacement(x.member || "");
                      }}
                    >
                      {x.member || "Slot kosong"}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-5 text-slate-500">Belum ada tugas sesuai filter.</p>
        )}
      </div>
    );
  }
  const pending = schedule.status === "pending";
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="bg-[#172844] p-5 text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="mb-7 flex items-center gap-3 text-lg font-bold">
          <Camera /> Jadwal Kamera
        </div>
        <nav className="flex gap-2 overflow-x-auto lg:block">
          {menus.map(([key, label], i) => (
            <div key={key} className="shrink-0">
              {i === 5 && (
                <p className="my-4 hidden text-[10px] tracking-wider text-blue-200 lg:block">
                  {member === "BOWO" ? "ADMINISTRASI KAS" : "MANAJEMEN JADWAL"}
                </p>
              )}
              <button
                className={
                  "mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm " +
                  (view === key
                    ? "bg-[#155eef] text-white"
                    : "text-slate-200 hover:bg-white/10")
                }
                onClick={() => {
                  setView(key);
                  setSelected([]);
                  setEdit(null);
                  setPreview(null);
                  setSearch("");
                  if (["team", "generate", "approval"].includes(key)) {
                    setTeamTab(key === "team" ? "recap" : "detail");
                    setSource(
                      key === "team" && schedule.status === "published"
                        ? "published"
                        : "draft",
                    );
                  }
                }}
              >
                {key === "home" ? (
                  <Home size={18} />
                ) : key.includes("cash") ? (
                  <Wallet size={18} />
                ) : key === "account" ? (
                  <UserRound size={18} />
                ) : (
                  <CalendarDays size={18} />
                )}
                <span className="whitespace-nowrap">{label}</span>
              </button>
            </div>
          ))}
        </nav>
        <div className="mt-6 border-t border-white/15 pt-4">
          <b>{member}</b>
          <p className="mt-1 text-xs text-slate-300">
            {member === "EMEN"
              ? "Scheduler"
              : member === "EVAN"
                ? "Approver"
                : member === "BOWO"
                  ? "Admin Uang Kas"
                  : "Anggota tim"}
          </p>
          <button
            className="mt-4 flex items-center gap-2 text-sm text-slate-300"
            onClick={() => signOut({ callbackUrl: "/" })}
          >
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </aside>
      <main className="min-w-0 p-4 lg:p-8">
        <header className="mb-7 flex items-center justify-between text-xs text-slate-500">
          <span>TAMSIR × MOI</span>
          <button onClick={() => reload()} aria-label="Muat ulang">
            <RefreshCw size={17} />
          </button>
        </header>
        <h1 className="mb-2 flex items-center gap-3 text-2xl font-bold">{view==='availability'&&<span className="grid h-12 w-12 place-items-center rounded-full border-2 border-blue-200 bg-blue-600 text-white"><CalendarDays/></span>}
          {view === "home"
            ? `Beranda 👋`
            : menus.find((x) => x[0] === view)?.[1]}
        </h1>
        <p className="mb-6 text-sm text-slate-500">
          {view === "home"
            ? `Selamat datang kembali, ${member}.`
            : view === "personal"
              ? "Lihat jadwal penugasan dan total PK (Persembahan Kasih) Anda."
              : ""}
        </p>
        {loading && (
          <p role="status" className="mb-4 text-sm">
            Memuat data…
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}
        {notice && (
          <p role="status" className="mb-4 text-sm text-blue-700">
            {notice}
          </p>
        )}
        {view === "home" && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <p className="text-sm text-slate-500">
                  Total PK Saya · {month}
                </p>
                <strong className="mt-3 block text-2xl">
                  {schedule.ownPK == null ? "—" : currency(schedule.ownPK)}
                </strong>
              </Card>
              <Card>
                <p className="text-sm text-slate-500">Jumlah Penugasan</p>
                <strong className="mt-3 block text-2xl">
                  {own.length} kali
                </strong>
              </Card>
              <Card>
                <p className="text-sm text-slate-500">Uang Kas Saya</p>
                <strong className="mt-3 block text-xl">
                  {unpaid(member).length
                    ? `${unpaid(member).length} bulan belum bayar`
                    : "Tidak ada tunggakan tercatat"}
                </strong>
              </Card>
            </div>
            <Card className="mt-5">
              <h2 className="text-lg font-bold">Jadwal Resmi Terdekat</h2>
              {next ? (
                <>
                  <p className="mt-4">
                    {next.date} · {next.location} {next.service}
                  </p>
                  <p>
                    {clock(next.start)}–{clock(next.end)} · {next.role}
                  </p>
                </>
              ) : (
                <p className="mt-4 text-slate-500">
                  Belum ada tugas resmi berikutnya.
                </p>
              )}
              <Button className="mt-4" onClick={() => setView("personal")}>
                Lihat Semua Jadwal →
              </Button>
            </Card>
            <Card className="mt-5">
              <h2 className="font-bold">Pengajuan saya</h2>
              {[
                ...(data.leaves || []).map((x: Data) => ({
                  ...x,
                  label:
                    x.kind === "day"
                      ? "Izin Seharian"
                      : x.kind === "month_off"
                        ? "OFF Satu Bulan"
                        : "Hanya Bisa Ibadah Tertentu",
                })),
                ...(data.requests || []).map((x: Data) => ({
                  ...x,
                  label: "Preferensi Ibadah",
                })),
              ]
                .sort((a, b) => b.created - a.created)
                .slice(0, 5)
                .map((x) => (
                  <p
                    key={x.label + x.id}
                    className="border-b border-slate-100 py-3 text-sm"
                  >
                    {x.day || x.month} · {x.label} · Tercatat
                  </p>
                ))}
            </Card>
          </>
        )}
        {view === "personal" && (
          <>
            {controls}
            <div className="mb-5 grid gap-4 sm:grid-cols-2">
              <Card>
                Total PK Saya
                <strong className="mt-2 block text-2xl">
                  {schedule.ownPK == null ? "—" : currency(schedule.ownPK)}
                </strong>
              </Card>
              <Card>
                Jumlah Penugasan
                <strong className="mt-2 block text-2xl">{own.length}</strong>
              </Card>
            </div>
            <div className="mb-4 flex gap-2">
              <Button variant="outline" onClick={() => setMode("list")}>
                List
              </Button>
              <Button variant="outline" onClick={() => setMode("grid")}>
                Grid
              </Button>
            </div>
            {mode === "list" ? (
              table(
                personalFiltered.map((x, i) => ({ x, i })),
                true,
              )
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {personalFiltered.map((x, i) => (
                  <Card key={i}>
                    <h3 className="font-bold">{x.date}</h3>
                    <p className="mt-3">
                      {x.location} · {x.service}
                    </p>
                    <p>
                      {clock(x.start)}–{clock(x.end)}
                    </p>
                    <p className="mt-3 text-sm text-blue-700">{x.role}</p>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
        {view === "availability" && (
          <AvailabilityForm data={data} exchanges={exchanges} reload={reload} />
        )}
        {["team", "generate", "approval"].includes(view) && manager && (
          <>
            {controls}
            <Card>
              <div className="flex flex-wrap gap-3">
                <p className="mr-auto font-bold">
                  {pending && schedule.published
                    ? "Menunggu Persetujuan Ulang"
                    : schedule.status || "Belum dibuat"}
                </p>
                {member === "EMEN" && !pending && (
                  <Button disabled={busy} onClick={() => act("generate")}>
                    Generate Jadwal
                  </Button>
                )}
                {member === "EMEN" && schedule.status === "published" && (
                  <Button disabled={busy} onClick={() => act("revise")}>
                    Edit Jadwal Resmi
                  </Button>
                )}
                {member === "EMEN" && schedule.status === "draft" && (
                  <Button
                    disabled={busy || (schedule.issues || []).length > 0}
                    onClick={() => act("submit")}
                  >
                    Kirim ke Evan
                  </Button>
                )}
                {member === "EVAN" && pending && (
                  <>
                    <Button
                      disabled={busy || (schedule.issues || []).length > 0}
                      onClick={() => act("approve")}
                    >
                      Approve & Terbitkan
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        const note = prompt("Catatan penolakan / revisi");
                        if (note?.trim()) act("reject", { note });
                      }}
                    >
                      Tolak / Minta Revisi
                    </Button>
                  </>
                )}
              </div>
              <p className="mt-3 text-sm text-slate-500">
                Versi {schedule.revision || 0}. Jadwal resmi tetap berlaku
                hingga revisi disetujui.
              </p>
              {schedule.approvalNote && (
                <p className="mt-3 text-sm">
                  Catatan Evan: {schedule.approvalNote}
                </p>
              )}
              {!!schedule.issues?.length && (
                <details className="mt-3 text-amber-700">
                  <summary>
                    {schedule.issues.length} masalah perlu diperiksa
                  </summary>
                  {schedule.issues.map((x: Data, i: number) => (
                    <p key={i}>
                      Slot {x.index}: {x.reason}
                    </p>
                  ))}
                </details>
              )}
            </Card>
            <div className="my-5 flex flex-wrap gap-2 rounded-xl bg-blue-50 p-2">
              <Button
                variant={teamTab === "recap" ? "default" : "ghost"}
                onClick={() => setTeamTab("recap")}
              >
                Rekap PK Anggota
              </Button>
              <Button
                variant={teamTab === "detail" ? "default" : "ghost"}
                onClick={() => setTeamTab("detail")}
              >
                Detail Jadwal
              </Button>
              <select
                className="max-w-52"
                aria-label="Versi jadwal"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="published">Jadwal resmi</option>
                <option value="draft">Draft / usulan</option>
              </select>
            </div>
            {teamTab === "recap" ? (
              <Card>
                <p className="mb-4 text-sm text-blue-700">
                  {source === "draft" && schedule.status !== "published"
                    ? "Estimasi PK draft — belum resmi"
                    : "PK jadwal resmi"}{" "}
                  · {month}
                </p>
                <Input
                  placeholder="Cari anggota"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <div className="mt-4 overflow-x-auto">
                  <table>
                    <thead>
                      <tr>
                        <th>Anggota</th>
                        <th>Jumlah Penugasan</th>
                        <th>Total PK</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.keys(
                        schedule.totals || schedule.draftSummary?.totals || {},
                      )
                        .filter((x) =>
                          x.toLowerCase().includes(search.toLowerCase()),
                        )
                        .sort()
                        .map((n) => (
                          <tr key={n}>
                            <td>{n}</td>
                            <td>{totals(n).count}</td>
                            <td>{currency(totals(n).pk)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  <Input
                    className="max-w-64"
                    placeholder="Cari petugas"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <Button variant="outline" onClick={() => setMode("list")}>
                    List
                  </Button>
                  <Button variant="outline" onClick={() => setMode("grid")}>
                    Grid
                  </Button>
                  {member === "EMEN" &&
                    schedule.status === "draft" &&
                    source === "draft" && (
                      <>
                        <Button
                          variant="outline"
                          disabled={selected.length !== 2}
                          onClick={() => {
                            try {
                              setPreview(
                                swapAssignments(
                                  slots,
                                  selected[0],
                                  selected[1],
                                  schedule.availability,
                                ),
                              );
                            } catch (e) {
                              setError((e as Error).message);
                            }
                          }}
                        >
                          Review Tukar (Swap)
                        </Button>
                        <Button
                          variant="outline"
                          disabled={selected.length < 3}
                          onClick={() => {
                            try {
                              setPreview(
                                rotateAssignments(
                                  slots,
                                  selected,
                                  schedule.availability,
                                ),
                              );
                            } catch (e) {
                              setError((e as Error).message);
                            }
                          }}
                        >
                          Review Rotasi
                        </Button>
                      </>
                    )}
                </div>
                {mode === "grid" ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    {[...new Set(filtered.map(({ x }) => x.date))].map(
                      (date) => (
                        <Card key={date}>
                          <h3 className="mb-3 font-bold">{date}</h3>
                          {filtered
                            .filter(({ x }) => x.date === date)
                            .map(({ x, i }) => (
                              <button
                                key={i}
                                className="mb-2 block w-full rounded-lg bg-blue-50 p-3 text-left text-sm"
                                onClick={() => {
                                  setEdit(i);
                                  setReplacement(x.member || "");
                                }}
                              >
                                {x.location} {x.service} · {clock(x.start)}–
                                {clock(x.end)}
                                <br />
                                {x.role} · {x.member || "Kosong"}
                              </button>
                            ))}
                        </Card>
                      ),
                    )}
                  </div>
                ) : (
                  table(filtered)
                )}
                <details className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
                  <summary className="font-bold">
                    Ketersediaan & Izin Tim
                  </summary>
                  {(schedule.availability || []).map((x: Data) => (
                    <p key={x.id} className="border-b py-3 text-sm">
                      <b>{x.member}</b> · {x.day || x.month} · {x.kind}{" "}
                      {x.services_json && x.services_json !== "[]"
                        ? `· ${JSON.parse(x.services_json)
                            .map((s: Data) => s.location + " " + s.service)
                            .join(", ")}`
                        : ""}
                      {x.note ? " · " + x.note : ""}
                    </p>
                  ))}
                  {(schedule.requests || []).map((x: Data) => (
                    <p key={"r" + x.id} className="py-2 text-sm">
                      {x.member} · {x.day} · {x.location} {x.service} ·
                      Preferensi · {x.note}
                    </p>
                  ))}
                </details>
                {member === "EMEN" && (
                  <details className="mt-4 rounded-xl border bg-white p-5">
                    <summary>Anggota untuk generate berikutnya</summary>
                    <p className="my-3 text-sm text-slate-500">
                      Status tidak menghapus akun, histori, atau jadwal yang
                      sudah dibuat.
                    </p>
                    {members.map((x) => (
                      <label
                        key={x.name}
                        className="flex justify-between border-b py-3"
                      >
                        {x.name}
                        <input
                          type="checkbox"
                          checked={!!x.schedule_active}
                          onChange={async (e) => {
                            try {
                              await api("generation-members", {
                                member: x.name,
                                active: e.target.checked,
                              });
                              await reload();
                            } catch (e) {
                              setError((e as Error).message);
                            }
                          }}
                        />
                      </label>
                    ))}
                  </details>
                )}
              </>
            )}
            {(view === "approval" || pending) && (
              <Card className="mt-5">
                <h2 className="font-bold">Perbandingan Sebelum → Sesudah</h2>
                <div className="mt-3 overflow-x-auto">
                  <table>
                    <thead>
                      <tr>
                        <th>Penugasan</th>
                        <th>Resmi</th>
                        <th>Usulan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(schedule.draft || [])
                        .filter(
                          (x: Slot) =>
                            !schedule.published ||
                            schedule.published.find(
                              (p: Slot) =>
                                p.date === x.date &&
                                p.location === x.location &&
                                p.service === x.service &&
                                p.role === x.role,
                            )?.member !== x.member,
                        )
                        .map((x: Slot, i: number) => (
                          <tr key={i}>
                            <td>
                              {x.date} · {x.location} {x.service} · {x.role}
                            </td>
                            <td>
                              {schedule.published?.find(
                                (p: Slot) =>
                                  p.date === x.date &&
                                  p.location === x.location &&
                                  p.service === x.service &&
                                  p.role === x.role,
                              )?.member || "Belum ada"}
                            </td>
                            <td>{x.member}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
            <Card className="mt-5">
              <h2 className="font-bold">Request Tukar / Perubahan</h2>
              {exchanges.records
                .filter((x: Data) => x.day.startsWith(month))
                .map((x: Data) => (
                  <p key={x.id} className="border-b py-3 text-sm">
                    {x.member} · {x.day} · {x.note} · Tercatat
                  </p>
                ))}
              <details className="mt-4">
                <summary>Riwayat keputusan dan perubahan</summary>
                {(schedule.history || []).map((x: Data) => (
                  <p key={x.revision} className="py-2 text-sm">
                    Versi {x.revision} · {x.actor} · {x.action} ·{" "}
                    {new Date(x.created).toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                    })}
                  </p>
                ))}
              </details>
            </Card>
          </>
        )}
        {["cash", "cash-admin"].includes(view) && (
          <>
            {view === "cash-admin" && member === "BOWO" ? (
              <Card>
                <h2 className="text-lg font-bold">Kelola Uang Kas Anggota</h2>
                <p className="my-3 text-sm text-slate-500">
                  Hanya periode tercatat yang dihitung sebagai tunggakan.
                </p>
                <div className="mb-4 flex flex-wrap gap-3">
                  <Input
                    className="max-w-64"
                    placeholder="Cari anggota"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <select
                    className="max-w-48"
                    value={cashFilter}
                    onChange={(e) => setCashFilter(e.target.value)}
                  >
                    <option value="all">Semua Status</option>
                    <option value="unpaid">Belum Bayar</option>
                    <option value="paid">Sudah Bayar</option>
                  </select>
                  <Button
                    variant="outline"
                    onClick={() => setCashSort(!cashSort)}
                  >
                    Urutkan tunggakan
                  </Button>
                </div>
                <div className="overflow-x-auto">
                  <table>
                    <thead>
                      <tr>
                        <th>Anggota</th>
                        <th>Status</th>
                        <th>Tunggakan</th>
                        <th>Periode</th>
                        <th>Diperbarui</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dues.members
                        .filter(
                          (n: string) =>
                            n.toLowerCase().includes(search.toLowerCase()) &&
                            (cashFilter === "all" ||
                              unpaid(n).length > 0 ===
                                (cashFilter === "unpaid")),
                        )
                        .sort((a: string, b: string) =>
                          cashSort
                            ? unpaid(b).length - unpaid(a).length
                            : a.localeCompare(b),
                        )
                        .map((n: string) => (
                          <tr key={n}>
                            <td>{n}</td>
                            <td>
                              {unpaid(n).length ? "Belum Bayar" : "Sudah Bayar"}
                            </td>
                            <td>{unpaid(n).length} bulan</td>
                            <td>{unpaid(n).join(", ") || "—"}</td>
                            <td>
                              {Math.max(
                                0,
                                ...dues.records
                                  .filter((x: Data) => x.member === n)
                                  .map((x: Data) => x.updated_at || 0),
                              )
                                ? new Date(
                                    Math.max(
                                      ...dues.records
                                        .filter((x: Data) => x.member === n)
                                        .map((x: Data) => x.updated_at || 0),
                                    ),
                                  ).toLocaleDateString("id-ID")
                                : "—"}
                            </td>
                            <td>
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setCashEdit(n);
                                  setPeriods(unpaid(n));
                                }}
                              >
                                Edit
                              </Button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : (
              <Card>
                <h2 className="text-lg font-bold">Status Pembayaran Saya</h2>
                <p className="mt-3 text-2xl font-bold">
                  {unpaid(member).length ? "Belum Bayar" : "Sudah Bayar"}
                </p>
                <p className="my-3">{unpaid(member).length} bulan</p>
                {unpaid(member).map((p: string) => (
                  <p className="border-t py-3" key={p}>
                    {p} · Belum Bayar
                  </p>
                ))}
                <p className="mt-4 rounded-xl bg-blue-50 p-4 text-sm">
                  Silakan menghubungi Bowo untuk informasi pembayaran.
                </p>
              </Card>
            )}
          </>
        )}
        {view === "account" && <Account member={member} />}
      </main>
      {reminder && (
        <Modal title="Pengingat Uang Kas" close={() => setReminder(false)}>
          <p>
            Anda belum membayar uang kas selama {unpaid(member).length} bulan.
          </p>
          <p className="my-4">
            Silakan menghubungi Bowo untuk informasi pembayaran.
          </p>
          <Button onClick={() => setReminder(false)}>Mengerti</Button>
        </Modal>
      )}
      {cashEdit && (
        <Modal
          title={"Periode Kas · " + cashEdit}
          close={() => setCashEdit("")}
        >
          <label>
            Bulan / Tahun
            <Input
              type="month"
              min="2000-01"
              max="2099-12"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </label>
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => {
              if (
                /^20\d{2}-(0[1-9]|1[0-2])$/.test(period) &&
                !periods.includes(period)
              )
                setPeriods([...periods, period].sort());
            }}
          >
            Tambah Periode
          </Button>
          <div className="my-4 flex flex-wrap gap-2">
            {periods.map((p) => (
              <Button
                key={p}
                variant="outline"
                onClick={() => setPeriods(periods.filter((x) => x !== p))}
              >
                {p} ×
              </Button>
            ))}
          </div>
          <p className="mb-4">
            {periods.length} bulan belum bayar. Hapus periode untuk menandai
            sudah bayar.
          </p>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api("dues", { member: cashEdit, periods });
                setCashEdit("");
                await reload();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Konfirmasi & Simpan
          </Button>
        </Modal>
      )}
      {edit !== null && slots[edit] && (
        <Modal
          title={
            "Penugasan · " + slots[edit].location + " " + slots[edit].service
          }
          close={() => setEdit(null)}
        >
          <p>
            {slots[edit].date} · {slots[edit].role} · {slots[edit].member}
          </p>
          {member === "EMEN" &&
          schedule.status === "draft" &&
          source === "draft" ? (
            <>
              <label className="mt-4 block">
                Ganti Petugas
                <select
                  value={replacement}
                  onChange={(e) => setReplacement(e.target.value)}
                >
                  <option value="">Slot kosong</option>
                  {(schedule.candidates?.[edit] || []).map((x: Data) => (
                    <option key={x.name} value={x.name} disabled={!!x.reason}>
                      {x.name}
                      {x.reason ? " — " + x.reason : ""}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="mt-4"
                disabled={busy}
                onClick={() =>
                  act("assign", { index: edit, member: replacement || null })
                }
              >
                Simpan ke Draft
              </Button>
              <p className="mt-4 text-sm text-slate-500">
                Untuk swap/rotasi, tutup dialog lalu pilih 2 atau lebih
                penugasan di tampilan List.
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm">
              Hanya Emen dapat mengubah draft. Evan menyetujui revisi.
            </p>
          )}
        </Modal>
      )}
      {preview && (
        <Modal
          title={
            selected.length === 2 ? "Review Tukar Jadwal" : "Review Rotasi"
          }
          close={() => setPreview(null)}
        >
          {selected.map((i) => (
            <p key={i} className="border-b py-3">
              {slots[i].date} · {slots[i].location} {slots[i].service} ·{" "}
              {slots[i].role}
              <br />
              {slots[i].member} → <b>{preview[i].member}</b>
            </p>
          ))}
          <p className="my-4 text-sm text-slate-500">
            Validasi final dilakukan lagi di server. Hasil disimpan sebagai
            draft.
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              act(
                selected.length === 2 ? "swap" : "rotate",
                selected.length === 2
                  ? { index: selected[0], targetIndex: selected[1] }
                  : { indices: selected },
              )
            }
          >
            Konfirmasi ke Draft
          </Button>
        </Modal>
      )}
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-32px)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl bg-white p-6 shadow-2xl"
        >
          <header className="mb-5 flex items-center justify-between">
            <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" aria-label="Tutup">
                ×
              </Button>
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const passwordSchema = z.object({
  current: z.string().min(1),
  next: z
    .string()
    .min(8)
    .max(256)
    .refine((x) => x !== "Password123", "Gunakan password pribadi"),
});
function Account({ member }: { member: string }) {
  const [message, setMessage] = useState("");
  const {
    register,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });
  return (
    <Card>
      <h2 className="text-lg font-bold">Akun · {member}</h2>
      <form
        className="mt-5 max-w-md space-y-4"
        onSubmit={handleSubmit(async (d) => {
          try {
            await api("password", d);
            setMessage("Password berhasil diperbarui.");
          } catch (e) {
            setMessage((e as Error).message);
          }
        })}
      >
        <label className="block">
          Password saat ini
          <Input
            type="password"
            autoComplete="current-password"
            {...register("current")}
          />
        </label>
        <label className="block">
          Password baru
          <Input
            type="password"
            autoComplete="new-password"
            {...register("next")}
          />
        </label>
        {errors.next && (
          <p className="text-sm text-red-600">{errors.next.message}</p>
        )}
        <Button disabled={isSubmitting}>Simpan Password</Button>
        <p role="status" className="text-sm">
          {message}
        </p>
      </form>
    </Card>
  );
}
