"use client";
import { ArrowLeftRight, ArrowRight, Clock3 } from "lucide-react";
import { type Slot } from "@/lib/scheduler";
import { assignmentChanges } from "../../schedule-diff.js";
import { scheduleDate, scheduleTime } from "./schedule-table";
export function AssignmentCard({
  slot,
  label,
  tone = "blue",
}: {
  slot: Omit<Slot, "amount"> | null;
  label?: string;
  tone?: "blue" | "green";
}) {
  return (
    <div
      className={`min-w-0 rounded-xl border p-4 ${tone === "green" ? "border-emerald-200 bg-emerald-50/60" : "border-blue-100 bg-blue-50/60"}`}
    >
      {label && (
        <p
          className={`mb-3 text-xs font-bold uppercase tracking-wide ${tone === "green" ? "text-emerald-700" : "text-blue-700"}`}
        >
          {label}
        </p>
      )}
      {slot ? (
        <>
          <p className="font-bold">
            {slot.location} · {slot.service}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {scheduleDate(slot.date)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {scheduleTime(slot.start)}–{scheduleTime(slot.end)} WIB
          </p>
          <p className="mt-4 text-lg font-bold">{slot.member || "Kosong"}</p>
          <span className="mt-2 inline-block rounded-full border border-blue-100 bg-white px-2 py-1 text-[11px] font-semibold">
            {slot.role}
          </span>
        </>
      ) : (
        <p className="py-6 text-sm text-slate-500">Belum ada penugasan</p>
      )}
    </div>
  );
}
export function SwapColumns({
  left,
  right,
  onSwap,
}: {
  left: Slot;
  right: Slot;
  onSwap?: () => void;
}) {
  return (
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
      <AssignmentCard slot={left} label="Penugasan kiri" />
      {onSwap ? (
        <button
          className="mx-auto rounded-full border border-blue-200 bg-white p-3 text-blue-600 shadow-sm hover:bg-blue-50"
          aria-label="Tukar petugas kiri dan kanan"
          onClick={onSwap}
        >
          <ArrowLeftRight size={25} />
        </button>
      ) : (
        <ArrowLeftRight
          aria-label="Bertukar petugas"
          size={25}
          className="mx-auto text-blue-600"
        />
      )}
      <AssignmentCard slot={right} label="Penugasan kanan" />
    </div>
  );
}
type Change = ReturnType<typeof assignmentChanges>[number];
export function ChangeCards({
  changes,
  beforeLabel = "Sebelum",
  afterLabel = "Sesudah",
}: {
  changes: Change[];
  beforeLabel?: string;
  afterLabel?: string;
}) {
  return (
    <div className="space-y-4">
      {changes.map((change) => (
        <div
          key={change.key}
          className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]"
        >
          <AssignmentCard slot={change.before} label={beforeLabel} />
          <ArrowRight
            aria-hidden
            size={20}
            className="mx-auto text-blue-500 max-sm:rotate-90"
          />
          <AssignmentCard slot={change.after} label={afterLabel} tone="green" />
        </div>
      ))}
    </div>
  );
}
export function ScheduleReview({
  before,
  after,
  label,
}: {
  before: Slot[];
  after: Slot[];
  label: string;
}) {
  const changes = assignmentChanges(before, after);
  return (
    <section className="mt-5 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Periksa Perubahan Sebelum Approval</h2>
      <p className="mt-1 text-sm text-slate-500">
        {label} → usulan saat ini.{" "}
        {changes.length
          ? `${changes.length} penugasan berubah.`
          : "Belum ada perubahan petugas."}
      </p>
      {!!changes.length && (
        <div className="mt-4">
          <ChangeCards changes={changes} />
        </div>
      )}
    </section>
  );
}
const actions: Record<string, string> = {
  generate: "Generate jadwal",
  plan: "Penyesuaian petugas",
  assign: "Ganti petugas",
  swap: "Tukar petugas",
  rotate: "Rotasi petugas",
  submit: "Dikirim untuk approval",
  approve_final: "Final approval Yusifa",
  reject_final: "Yusifa meminta revisi",
  send_revision: "Revisi dikirim ke Emen",
  accept_revision: "Emen setuju, review Evan ulang",
  decline_revision: "Emen meminta revisi lanjutan",
  approve: "Evan menyetujui · Menunggu Yusifa",
  reject: "Diminta revisi",
  revise: "Mulai revisi",
  simulation_approve: "Simulasi approval",
};
export function ScheduleHistory({
  history,
}: {
  history: Array<{
    revision: number;
    actor: string;
    action: string;
    created: number;
    changes: Change[];
    note?: string | null;
  }>;
}) {
  return (
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Clock3 size={19} className="text-blue-600" />
        Riwayat Perubahan
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        Lihat siapa yang mengubah jadwal dan bandingkan sebelum–sesudahnya.
      </p>
      <div className="mt-4 divide-y divide-slate-100">
        {history.map((event, i) => (
          <details
            key={event.revision}
            className="py-4"
            open={
              i === 0 && event.changes?.length > 0 && event.changes.length <= 4
            }
          >
            <summary className="text-sm">
              <span className="font-bold">
                Versi {event.revision} · {actions[event.action] || event.action}
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                {event.actor} ·{" "}
                {new Date(Number(event.created)).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}{" "}
                · {event.changes?.length || 0} perubahan petugas
              </span>
            </summary>
            <div className="mt-4">
              {event.note && (
                <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  Alasan / catatan: {event.note}
                </p>
              )}
              {event.changes?.length ? (
                <ChangeCards changes={event.changes} />
              ) : (
                <p className="text-sm text-slate-500">
                  Susunan petugas tetap. Status atau catatan jadwal diperbarui
                  pada versi ini.
                </p>
              )}
            </div>
          </details>
        ))}
      </div>
      {!history.length && (
        <p className="mt-4 text-sm text-slate-500">
          Belum ada perubahan tercatat.
        </p>
      )}
    </section>
  );
}
