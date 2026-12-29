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
import { PasswordForm } from "./password-form";
import { RecoveryEmailForm } from "./recovery-email";
import { ScheduleTable, ScheduleMatrix } from "./schedule-table";
import {
  AssignmentCard,
  SwapColumns,
  ChangeCards,
  ScheduleReview,
  ScheduleHistory,
} from "./schedule-review";
import { assignmentChanges } from "../../schedule-diff.js";
import { AssignmentPlanner } from "./assignment-planner";
import { ApprovalActions, ApprovalSteps } from "./approval-actions";
import { ApprovalResult } from "./approval-result";
import { isApprovalAction, approvalSuccess, approvalFailure, type ApprovalFeedback } from "@/lib/approval-feedback";
import { GenerationAssistant } from "./generation-assistant";
import { PKRecap } from "./pk-recap";
import { canViewTeamPK } from "../../schedule-view.js";
import { ScheduleStatus, ScheduleStatusBadge } from "./schedule-status";
import { AvailabilityForm } from "./availability-form";
import { CameraTour } from "./camera-tour";
import { SERVICE_RULES, type Slot } from "@/lib/scheduler";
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
      { httpStatus: r.status },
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
  const manager = ["EMEN", "EVAN", "YUSIFA"].includes(member),
    pkReviewer = canViewTeamPK(member),
    [view, setView] = useState(member === "YUSIFA" ? "approval" : "home"),
    [month, setMonth] = useState(monthNow),
    [data, setData] = useState<Data>({}),
    [schedule, setSchedule] = useState<Data>({}),
    [dues, setDues] = useState<Data>({ members: [], records: [] }),
    [locks, setLocks] = useState<Data>({
      lockedMonths: [],
    }),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [reminder, setReminder] = useState(false),
    [reminded, setReminded] = useState(false),
    [notice, setNotice] = useState("");
  const [overview, setOverview] = useState<Data>({
    records: [],
    latestFinalMonth: null,
  });
  const [teamTab, setTeamTab] = useState(
      member === "YUSIFA" ? "detail" : "recap",
    ),
    [mode, setMode] = useState("list"),
    [source, setSource] = useState(member === "YUSIFA" ? "draft" : "published"),
    [location, setLocation] = useState(""),
    [service, setService] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<number[]>([]),
    [edit, setEdit] = useState<number | null>(null),
    [swapTarget, setSwapTarget] = useState(""),
    [editMode, setEditMode] = useState("replace"),
    [swapSearch, setSwapSearch] = useState(""),
    [editError, setEditError] = useState(""),
    [preview, setPreview] = useState<Slot[] | null>(null),
    [members, setMembers] = useState<Data[]>([]),
    [cashEdit, setCashEdit] = useState(""),
    [periods, setPeriods] = useState<string[]>([]),
    [period, setPeriod] = useState(""),
    [cashFilter, setCashFilter] = useState("all"),
    [cashSort, setCashSort] = useState(false),
    [busy, setBusy] = useState(false),
    [generationAssistant, setGenerationAssistant] = useState(false),
    [approvalResult, setApprovalResult] = useState<ApprovalFeedback | null>(null);
  async function reload() {
    const request = ++requestCount.current;
    setLoading(true);
    setError("");
    try {
      const [a, b, c, d, e] = await Promise.all([
        member === "YUSIFA" ? Promise.resolve({ user: member }) : api("state"),
        api("schedule?month=" + month),
        member === "YUSIFA"
          ? Promise.resolve({ records: [], members: [] })
          : api("dues"),
        member === "YUSIFA"
          ? Promise.resolve({ lockedMonths: [] })
          : api("availability-locks"),
        manager
          ? api("schedule-overview")
          : Promise.resolve({ records: [], latestFinalMonth: null }),
      ]);
      if (request !== requestCount.current) return;
      setData(a);
      setSchedule(b);
      setDues(c);
      setLocks(d);
      setOverview(e);
      if (member === "EMEN")
        setMembers((await api("generation-members")).members);
      if (!reminderChecked.current) {
        reminderChecked.current = true;
        let seen = false;
        try {
          seen = sessionStorage.getItem("frame-reminder:" + loginId) === "seen";
        } catch {}
        const hasDues = (c.records || []).some(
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
    setEditError("");
    setNotice("");
    if (isApprovalAction(action)) setApprovalResult(null);
    try {
      const response = await api("schedule/" + action, {
        month,
        revision: schedule.revision,
        availabilityRevision: schedule.availabilityRevision,
        ...extra,
      });
      setSelected([]);
      setEdit(null);
      setPreview(null);
      await reload();
      const feedback = approvalSuccess(action, month, response, typeof extra.note === "string" ? extra.note : undefined);
      if (feedback) {
        setApprovalResult(feedback);
        if (feedback.kind === "success") setNotice(feedback.title + " · " + feedback.status);
        return feedback.kind === "success";
      }
      setNotice("Perubahan tersimpan. Cek status dan riwayat review.");
      return true;
    } catch (e) {
      const feedback = approvalFailure(action, month, e);
      if (feedback) setApprovalResult(feedback);
      else if (edit !== null || preview) setEditError((e as Error).message);
      else setError((e as Error).message);
      return false;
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
  const menus =
    member === "YUSIFA"
      ? [
          ["approval", "Final Approval"],
          ["account", "Akun"],
        ]
      : [
          ["home", "Beranda"],
          ["personal", "Jadwal Saya"],
          ["availability", "Ketersediaan & Izin"],
          ["cash", "Uang Kas Saya"],
          ["account", "Akun"],
          ...(manager
            ? [
                ["team", "Jadwal Seluruh Tim"],
                ...(pkReviewer ? [["pk-recap", "Rekap PK"]] : []),
                [
                  member === "EMEN" ? "generate" : "approval",
                  member === "EMEN" ? "Generate Jadwal" : "Approve Jadwal",
                ],
              ]
            : []),
          ...(member === "BOWO"
            ? [["cash-admin", "Kelola Uang Kas Anggota"]]
            : []),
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
  function openPKRecap() {
    setSearch("");
    setTeamTab("recap");
    setSource(schedule.status === "published" || !schedule.draft?.length ? "published" : "draft");
  }
  const canEditDraft =
    ["EMEN", "EVAN"].includes(member) &&
    (member === "EVAN"
      ? ["draft", "pending"].includes(schedule.status)
      : ["draft", "pending", "evan_revision"].includes(schedule.status)) &&
    source === "draft";
  const personalSessionKeys = new Set(
    personalFiltered.map((x) => [x.date, x.location, x.service].join("|")),
  );
  const personalTeamRows: Array<{ x: Slot; i: number }> = (
    manager ? schedule.published || [] : schedule.teammates || []
  )
    .filter((x: Slot) =>
      personalSessionKeys.has([x.date, x.location, x.service].join("|")),
    )
    .map((x: Slot, i: number) => ({ x, i }));
  function openAssignment(index: number) {
    setEdit(index);
    setEditMode("replace");
    setSwapSearch("");
    setSwapTarget("");
    setEditError("");
  }

  function prepareSwap(left: number, right: number) {
    const next = slots.map((s) => ({ ...s }));
    next[left].member = slots[right].member;
    next[right].member = slots[left].member;
    setSelected([left, right]);
    setPreview(next);
    setEdit(null);
  }
  function navigate(key: string) {
    setView(key);
    setSelected([]);
    setEdit(null);
    setPreview(null);
    setSearch("");
    if (key === "pk-recap" && pkReviewer) {
      openPKRecap();
    }
    if (["team", "generate", "approval"].includes(key)) {
      setTeamTab("detail");
      setSource(key === "team" && schedule.status === "published" ? "published" : "draft");
    }
  }
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="min-w-0 bg-[#172844] p-5 text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="mb-7 flex items-center gap-3 text-lg font-bold">
          <Camera /> Jadwal Kamera
        </div>
        <nav className="flex max-w-full gap-2 overflow-x-auto lg:block">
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
                data-camera-guide={`nav-${key}`}
                onClick={() => navigate(key)}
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
              : member === "YUSIFA"
                ? "Final Approver"
                : member === "EVAN"
                  ? "Reviewer"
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
          <div className="flex items-center gap-3">
            <CameraTour key={member} member={member} ready={reminded && !loading && !reminder} navigate={navigate} />
            <button onClick={() => reload()} aria-label="Muat ulang">
              <RefreshCw size={17} />
            </button>
          </div>
        </header>
        <h1 data-camera-guide="view-heading" className="mb-2 flex items-center gap-3 text-2xl font-bold">
          {view === "availability" && (
            <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-blue-200 bg-blue-600 text-white">
              <CalendarDays />
            </span>
          )}
          {view === "home"
            ? `Beranda 👋`
            : member === "YUSIFA" && view === "team"
              ? "Detail Jadwal untuk Final Approval"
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
            <div className="mb-4 flex flex-wrap gap-2">
              <Button
                variant={mode === "list" ? "default" : "outline"}
                onClick={() => setMode("list")}
              >
                Tabel per Tanggal
              </Button>
              <Button
                variant={mode === "grid" ? "default" : "outline"}
                onClick={() => setMode("grid")}
              >
                Tabel Bulanan
              </Button>
            </div>
            <p className="mb-3 text-sm text-slate-500">
              Nama kamu ditandai biru. Tim yang tampil adalah rekan pada sesi
              pelayananmu.
            </p>
            {mode === "list" ? (
              <ScheduleTable
                rows={personalTeamRows}
                member={member}
                caption="Jadwal saya dan tim per sesi"
              />
            ) : (
              <ScheduleMatrix rows={personalTeamRows} member={member} />
            )}
          </>
        )}
        {view === "availability" && (
          <AvailabilityForm
            data={data}
            locks={locks}
            reload={reload}
            member={member}
          />
        )}
        {view === "pk-recap" && pkReviewer && (
          <>
            <div className="mb-5 flex flex-wrap items-end gap-3">
              <Button variant="outline" aria-label="Bulan sebelumnya" onClick={() => shiftMonth(-1)}><ArrowLeft size={16}/></Button>
              <label>Bulan<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)}/></label>
              <Button variant="outline" aria-label="Bulan berikutnya" onClick={() => shiftMonth(1)}><ArrowRight size={16}/></Button>
            </div>
            <PKRecap member={member} schedule={schedule} month={month} source={source} setSource={setSource} loading={loading}/>
          </>
        )}
        {["team", "generate", "approval"].includes(view) && manager && (
          <>
            {["generate", "approval"].includes(view) && (
              <ScheduleStatus
                records={overview.records || []}
                selectedMonth={month}
                history={schedule.history || []}
                onSelect={(value: string) => {
                  const selectedSchedule = (overview.records || []).find(
                    (record: Data) => record.month === value,
                  );
                  setMonth(value);
                  setView("team");
                  setSource(
                    selectedSchedule?.status === "published"
                      ? "published"
                      : "draft",
                  );
                  setTeamTab("detail");
                  setSearch("");
                  setLocation("");
                  setService("");
                  setSelected([]);
                  setEdit(null);
                  setPreview(null);
                }}
                latestFinalMonth={overview.latestFinalMonth}
                onNext={(value: string) => {
                  setMonth(value);
                  setSource("draft");
                  setTeamTab("detail");
                }}
              />
            )}
            {controls}
            <Card>
              <ApprovalSteps status={schedule.status} />
              <div className="flex flex-wrap gap-3">
                <p className="mr-auto font-bold">
                  <ScheduleStatusBadge
                    status={schedule.status}
                    action={schedule.history?.[0]?.action}
                  />
                </p>
                {member === "EMEN" &&
                  (!schedule.status || schedule.status === "draft") &&
                  (!overview.latestFinalMonth ||
                    month > overview.latestFinalMonth) && (
                    <Button
                      disabled={busy || loading}
                      onClick={() => setGenerationAssistant(true)}
                    >
                      Generate Jadwal
                    </Button>
                  )}
                <ApprovalActions
                  member={member}
                  schedule={schedule}
                  busy={busy || loading}
                  act={act}
                />
              </div>
              <p className="mt-3 text-sm text-slate-500">
                Versi {schedule.revision || 0}.{" "}
                {schedule.status === "published"
                  ? "Jadwal final dikunci dan tidak dapat diedit atau digenerate ulang."
                  : "Setiap perubahan tersimpan sebagai versi baru. Jadwal belum final hingga Yusifa menyetujui setelah review Evan."}
              </p>
              {schedule.approvalNote && (
                <p className="mt-3 text-sm">
                  Catatan review: {schedule.approvalNote}
                </p>
              )}
              {!!schedule.travelWarnings?.length && (
                <section className="mt-4 space-y-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                  <h3 className="font-semibold">
                    Catatan jeda lokasi pada usulan jadwal
                  </h3>
                  {schedule.travelWarnings.map((warning: Data) => (
                    <div key={warning.key}>
                      <p>{warning.message}</p>
                      {warning.confirmation && (
                        <p className="mt-1">
                          Pertimbangan {warning.confirmation.actor}:{" "}
                          {warning.confirmation.note}
                        </p>
                      )}
                    </div>
                  ))}
                </section>
              )}
              {!!schedule.issues?.length && (
                <details open className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                  <summary className="cursor-pointer font-semibold">
                    {schedule.issues.length} masalah perlu diperiksa sebelum mengirim atau menyetujui jadwal
                  </summary>
                  <p className="mt-2 text-sm">Perbaiki posisi yang bermasalah saja. Tidak perlu generate ulang.</p>
                  <ul className="mt-3 space-y-3">
                    {schedule.issues.map((x: Data, i: number) => {
                      const slot = schedule.draft?.[x.index];
                      return (
                        <li key={i} className="rounded-lg border border-amber-200 bg-white p-3 text-sm">
                          {slot && (
                            <p className="font-semibold">
                              {slot.member || "Belum ada petugas"} · {new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(slot.date + "T00:00:00Z"))}
                              <br />
                              {slot.location} {slot.service} · {slot.role}
                            </p>
                          )}
                          <p className="mt-1 font-medium">{x.reason}</p>
                          {x.detail && <p className="mt-1">{x.detail}</p>}
                          {Array.isArray(x.suggestions) && (
                            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-slate-700">
                              <p className="font-semibold">Saran pengganti (sesuai jadwal saat ini)</p>
                              {x.suggestions.length ? (
                                <ul className="mt-1 space-y-1">
                                  {x.suggestions.map((suggestion: Data, index: number) => (
                                    <li key={suggestion.name}>
                                      <strong>{suggestion.name}</strong>{index === 0 ? " (disarankan)" : ""} · {suggestion.reason}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="mt-1">Tidak ada pengganti langsung yang sesuai. Pertimbangkan tukar posisi atau konfirmasi ketersediaan anggota.</p>
                              )}
                              <p className="mt-2 text-xs">Saran tidak wajib diikuti. Konfirmasi langsung jika perlu.</p>
                            </div>
                          )}
                          {slot && canEditDraft && (
                            <Button
                              variant="outline"
                              className="mt-2"
                              disabled={busy || loading}
                              onClick={() => openAssignment(x.index)}
                            >
                              Ubah petugas ini
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </Card>
            <div className="my-5 flex flex-wrap gap-2 rounded-xl bg-blue-50 p-2">
              {pkReviewer && (
                <Button
                  variant={teamTab === "recap" ? "default" : "ghost"}
                  onClick={openPKRecap}
                >
                  Rekap PK Anggota
                </Button>
              )}
              <Button
                variant={teamTab === "detail" ? "default" : "ghost"}
                onClick={() => setTeamTab("detail")}
              >
                Detail Jadwal
              </Button>
              <Button
                variant={teamTab === "review" ? "default" : "ghost"}
                onClick={() => setTeamTab("review")}
              >
                Riwayat & Review
              </Button>
              {teamTab !== "recap" && <select
                className="max-w-52"
                aria-label="Versi jadwal"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="published">Jadwal resmi</option>
                <option value="draft">Draft / usulan</option>
              </select>}
            </div>
            {teamTab === "review" ? (
              <>
                <ScheduleReview
                  before={schedule.reviewBaseline || []}
                  after={schedule.draft || []}
                  label={schedule.reviewBaselineLabel || "Jadwal sebelumnya"}
                />
                <ScheduleHistory history={schedule.history || []} />
              </>
            ) : teamTab === "recap" && pkReviewer ? (
              <PKRecap member={member} schedule={schedule} month={month} source={source} setSource={setSource} loading={loading}/>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  <Input
                    className="max-w-64"
                    placeholder="Cari petugas"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <Button
                    variant={mode === "list" ? "default" : "outline"}
                    onClick={() => setMode("list")}
                  >
                    Tabel per Tanggal
                  </Button>
                  <Button
                    variant={mode === "grid" ? "default" : "outline"}
                    onClick={() => setMode("grid")}
                  >
                    Tabel Bulanan
                  </Button>
                </div>
                {canEditDraft && (
                  <p className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">
                    Klik Ubah pada petugas untuk mengganti orang atau menukarnya
                    dengan penugasan lain. Perubahan baru menjadi jadwal resmi
                    setelah final approval Yusifa.
                  </p>
                )}
                {mode === "grid" ? (
                  <ScheduleMatrix
                    rows={filtered}
                    editable={canEditDraft}
                    onEdit={openAssignment}
                    baseline={
                      source === "draft" ? schedule.reviewBaseline : undefined
                    }
                  />
                ) : (
                  <ScheduleTable
                    rows={filtered}
                    editable={canEditDraft}
                    onEdit={openAssignment}
                    baseline={
                      source === "draft" ? schedule.reviewBaseline : undefined
                    }
                  />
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
      {approvalResult && <ApprovalResult feedback={approvalResult} close={() => setApprovalResult(null)} reload={reload}/>}
      {generationAssistant && member === "EMEN" && (
        <GenerationAssistant
          month={month}
          revision={schedule.revision || 0}
          availabilityRevision={schedule.availabilityRevision}
          existingDraft={!!schedule.draft?.length}
          close={() => setGenerationAssistant(false)}
          onSaved={async () => { await reload(); setSource("draft"); setTeamTab("detail"); setGenerationAssistant(false); setNotice("Draft baru tersimpan. Periksa kembali sebelum dikirim ke Evan."); }}
        />
      )}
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
          wide
          title={
            "Ubah Petugas · " + slots[edit].location + " " + slots[edit].service
          }
          close={() => setEdit(null)}
        >
          <p>
            {slots[edit].date} · {slots[edit].role} · {slots[edit].member}
          </p>
          {canEditDraft ? (
            <>
              {editError && (
                <p
                  role="alert"
                  className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"
                >
                  {editError}
                </p>
              )}
              <div className="my-4 flex gap-2 rounded-xl bg-blue-50 p-2">
                <Button
                  variant={editMode === "replace" ? "default" : "ghost"}
                  onClick={() => setEditMode("replace")}
                >
                  Ganti Petugas
                </Button>
                <Button
                  variant={editMode === "swap" ? "default" : "ghost"}
                  onClick={() => setEditMode("swap")}
                >
                  Tukar Petugas
                </Button>
              </div>
              {editMode === "replace" ? (
                <AssignmentPlanner
                  key={edit + ":" + schedule.revision}
                  slots={slots}
                  index={edit}
                  availability={schedule.availability || []}
                  busy={busy}
                  onSave={(data) => act("plan", data)}
                />
              ) : (
                <div className="space-y-4">
                  <h3 className="font-semibold">
                    Pilih dua penugasan untuk ditukar
                  </h3>
                  <p className="my-2 text-sm text-slate-500">
                    Petugas di atas akan bertukar tempat dengan petugas pada
                    penugasan yang kamu pilih.
                  </p>
                  <label className="block space-y-2">
                    Penugasan kiri
                    <select
                      value={edit}
                      onChange={(e) => {
                        setEdit(Number(e.target.value));
                        setSwapTarget("");
                        setEditError("");
                      }}
                    >
                      {slots.map((slot, i) => (
                        <option key={i} value={i}>
                          {slot.member || "Kosong"} · {slot.date} ·{" "}
                          {slot.location} {slot.service} · {slot.role}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Input
                    aria-label="Cari pasangan tukar"
                    placeholder="Cari nama, lokasi, atau tanggal pasangan tukar"
                    value={swapSearch}
                    onChange={(e) => setSwapSearch(e.target.value)}
                  />
                  <label className="block space-y-2">
                    Penugasan kanan
                    <select
                      value={swapTarget}
                      onChange={(e) => {
                        setSwapTarget(e.target.value);
                        setEditError("");
                      }}
                    >
                      <option value="">Pilih penugasan lain</option>
                      {slots.map((slot, i) =>
                        i !== edit &&
                        slot.member &&
                        slot.member !== slots[edit].member &&
                        (!swapSearch ||
                          [
                            slot.member,
                            slot.date,
                            slot.location,
                            slot.service,
                            slot.role,
                          ]
                            .join(" ")
                            .toLowerCase()
                            .includes(swapSearch.toLowerCase())) ? (
                          <option key={i} value={i}>
                            {slot.member} · {slot.date} · {slot.location}{" "}
                            {slot.service} · {slot.role}
                          </option>
                        ) : null,
                      )}
                    </select>
                  </label>
                  <div className="mt-4">
                    {swapTarget !== "" && slots[Number(swapTarget)] ? (
                      <>
                        <SwapColumns
                          left={slots[edit]}
                          right={slots[Number(swapTarget)]}
                          onSwap={() => prepareSwap(edit, Number(swapTarget))}
                        />
                        <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                          <b>Hasil setelah ditukar</b>
                          <p className="mt-2">
                            {slots[edit].member} →{" "}
                            {slots[Number(swapTarget)].location}{" "}
                            {slots[Number(swapTarget)].service} ·{" "}
                            {slots[Number(swapTarget)].role}
                          </p>
                          <p className="mt-1">
                            {slots[Number(swapTarget)].member} →{" "}
                            {slots[edit].location} {slots[edit].service} ·{" "}
                            {slots[edit].role}
                          </p>
                        </div>
                      </>
                    ) : (
                      <AssignmentCard
                        slot={slots[edit]}
                        label="Penugasan kiri · pilih pasangan di kanan"
                      />
                    )}
                  </div>
                  <Button
                    className="mt-3"
                    variant="outline"
                    disabled={swapTarget === "" || !slots[edit].member || busy}
                    onClick={() => {
                      try {
                        prepareSwap(edit, Number(swapTarget));
                      } catch (e) {
                        setEditError((e as Error).message);
                      }
                    }}
                  >
                    Lihat Hasil Pertukaran
                  </Button>
                </div>
              )}
            </>
          ) : (
            <p className="mt-4 text-sm">
              Emen dan Evan dapat mengubah jadwal sebelum final. Jadwal resmi
              berubah setelah disetujui Evan.
            </p>
          )}
        </Modal>
      )}
      {preview && (
        <Modal
          wide
          title="Konfirmasi Pertukaran Petugas"
          close={() => setPreview(null)}
        >
          {editError && (
            <p
              role="alert"
              className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              {editError}
            </p>
          )}
          <ChangeCards
            changes={assignmentChanges(
              selected.map((i) => slots[i]),
              selected.map((i) => preview[i]),
            )}
          />
          <p className="my-4 text-sm text-slate-500">
            Perubahan disimpan ke usulan jadwal dan akan diperiksa kembali.
            Jadwal resmi menunggu persetujuan Evan.
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              act("plan", {
                changes: selected.map((index) => ({
                  index,
                  member: preview[index].member,
                })),
              })
            }
          >
            Simpan Pertukaran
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
  wide = false,
}: {
  wide?: boolean;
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
          className={
            "fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6 " +
            (wide ? "max-w-3xl" : "max-w-xl")
          }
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

function Account({ member }: { member: string }) {
  return (
    <Card>
      <PasswordForm member={member} />
      <RecoveryEmailForm />
    </Card>
  );
}
