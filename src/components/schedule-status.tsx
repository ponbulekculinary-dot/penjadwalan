"use client";
import { Button } from "./ui/button";
type Data = Record<string, any>;
export const scheduleStatusText = (status?: string, action?: string) =>
  status === "published"
    ? "Disetujui · Final"
    : status === "pending"
      ? "Menunggu persetujuan Evan"
      : status === "pending_final"
        ? "Menunggu final approval Yusifa"
        : status === "evan_revision"
          ? "Revisi Evan · Menunggu Emen"
          : status === "draft"
            ? ["reject", "reject_final", "decline_revision"].includes(
                action || "",
              )
              ? "Perlu revisi"
              : "Draft · Belum dikirim"
            : "Belum dibuat";
const actions: Record<string, string> = {
  generate: "Jadwal digenerate",
  assign: "Ganti petugas",
  plan: "Ubah penugasan",
  swap: "Tukar petugas",
  rotate: "Rotasi petugas",
  submit: "Dikirim ke Evan",
  approve: "Evan menyetujui · Dikirim ke Yusifa",
  approve_final: "Yusifa menyetujui · Terbit",
  reject_final: "Yusifa meminta revisi · Kembali ke Emen",
  send_revision: "Evan mengirim revisi ke Emen",
  accept_revision: "Emen menyetujui revisi · Review Evan ulang",
  decline_revision: "Emen meminta revisi lanjutan",
  reject: "Evan meminta revisi",
  simulation_approve: "Persetujuan simulasi",
  revise: "Revisi dibuka (riwayat lama)",
};
const monthText = (month: string) =>
  new Date(month + "-01T12:00:00Z").toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
const timeText = (value: unknown) =>
  value
    ? new Date(Number(value)).toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    : "—";
function nextMonth(month: string) {
  const d = new Date(month + "-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
}
export function ScheduleStatusBadge({
  status,
  action,
}: {
  status?: string;
  action?: string;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${status === "published" ? "bg-emerald-50 text-emerald-800" : status === "pending" ? "bg-amber-50 text-amber-900" : ["reject", "reject_final", "decline_revision"].includes(action || "") ? "bg-rose-50 text-rose-800" : "bg-blue-50 text-blue-800"}`}
    >
      {scheduleStatusText(status, action)}
    </span>
  );
}
export function ScheduleStatus({
  records,
  selectedMonth,
  history,
  onSelect,
  latestFinalMonth,
  onNext,
}: {
  records: Data[];
  selectedMonth: string;
  history: Data[];
  onSelect: (month: string) => void;
  latestFinalMonth?: string;
  onNext: (month: string) => void;
}) {
  return (
    <section className="my-5 space-y-5" aria-label="Status dan riwayat jadwal">
      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">Status Jadwal & Approval</h2>
        <p className="mt-2 text-sm text-slate-500">
          Pantau review Evan, final approval Yusifa, dan versi terbaru setiap
          bulan. Klik Lihat untuk membuka rincian dan riwayatnya.
        </p>
        {latestFinalMonth && (
          <div className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
            <p>
              Jadwal sampai {monthText(latestFinalMonth)} sudah ditutup. Jadwal
              final tidak dapat diubah atau digenerate ulang.
            </p>
            <Button
              variant="outline"
              onClick={() => onNext(nextMonth(latestFinalMonth))}
            >
              Buka {monthText(nextMonth(latestFinalMonth))}
            </Button>
          </div>
        )}
        <div className="mt-4 overflow-x-auto">
          <table aria-label="Status jadwal per bulan">
            <thead>
              <tr>
                <th>Bulan</th>
                <th>Versi</th>
                <th>Status</th>
                <th>Dikirim ke Evan</th>
                <th>Final approval Yusifa</th>
                <th>Terakhir diperbarui</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {!records.length ? (
                <tr>
                  <td colSpan={7}>Belum ada jadwal yang digenerate.</td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr
                    key={r.month}
                    className={r.month === selectedMonth ? "bg-blue-50/60" : ""}
                  >
                    <td className="whitespace-nowrap font-semibold">
                      {monthText(r.month)}
                    </td>
                    <td>V{r.revision}</td>
                    <td>
                      <ScheduleStatusBadge
                        status={r.status}
                        action={r.action}
                      />
                      {r.approval_note && (
                        <p className="mt-2 max-w-xs text-xs text-slate-500">
                          {r.approval_note}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {timeText(r.submitted_at)}
                    </td>
                    <td className="whitespace-nowrap">
                      {r.status === "published"
                        ? timeText(r.published_at)
                        : "Belum disetujui"}
                      {r.status === "published" && r.approved_by && (
                        <p className="text-xs text-slate-500">
                          Oleh {r.approved_by}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {timeText(r.updated_at)}
                      <p className="text-xs text-slate-500">
                        {actions[r.action] || r.action} · {r.updated_by}
                      </p>
                    </td>
                    <td>
                      <Button
                        variant="outline"
                        onClick={() => onSelect(r.month)}
                      >
                        Lihat
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-bold">
          Riwayat Versi · {monthText(selectedMonth)}
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Nomor versi naik setiap perubahan disimpan, termasuk pengiriman dan
          keputusan approval.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table aria-label="Riwayat versi jadwal">
            <thead>
              <tr>
                <th>Versi</th>
                <th>Waktu</th>
                <th>Oleh</th>
                <th>Aktivitas</th>
                <th>Status setelah perubahan</th>
              </tr>
            </thead>
            <tbody>
              {!history.length ? (
                <tr>
                  <td colSpan={5}>Belum ada riwayat untuk bulan ini.</td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.revision}>
                    <td>V{h.revision}</td>
                    <td className="whitespace-nowrap">{timeText(h.created)}</td>
                    <td>{h.actor}</td>
                    <td>
                      {actions[h.action] || h.action}
                      {h.note && (
                        <p className="mt-2 text-sm text-amber-900">
                          Alasan: {h.note}
                        </p>
                      )}
                    </td>
                    <td>
                      {h.status ? (
                        <ScheduleStatusBadge
                          status={h.status}
                          action={h.action}
                        />
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
