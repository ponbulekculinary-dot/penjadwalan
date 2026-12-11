"use client";
import { useState } from "react";
import { Button } from "./ui/button";
import { Modal } from "./dashboard";
type Data = Record<string, any>;
export function ApprovalActions({
  member,
  schedule,
  busy,
  act,
}: {
  member: string;
  schedule: Data;
  busy: boolean;
  act: (action: string, extra?: Data) => Promise<boolean>;
}) {
  const [dialog, setDialog] = useState<{
      action: string;
      title: string;
    } | null>(null),
    [note, setNote] = useState("");
  const invalid = !!schedule.issues?.length;
  const reason = (action: string, title: string) => {
    setNote("");
    setDialog({ action, title });
  };
  const status = schedule.status;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {member === "EMEN" && status === "draft" && (
          <Button disabled={busy || invalid} onClick={() => act("submit")}>
            Kirim ke Evan untuk Review
          </Button>
        )}
        {member === "EVAN" && status === "pending" && (
          <>
            <Button
              disabled={busy || invalid || schedule.requiresEmenReview}
              onClick={() => act("approve")}
            >
              Setujui & Kirim ke Yusifa
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => reason("send_revision", "Kirim Revisi ke Emen")}
            >
              Kirim Revisi ke Emen
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => reason("reject", "Minta Revisi dari Emen")}
            >
              Tolak / Minta Revisi
            </Button>
          </>
        )}
        {member === "EMEN" && status === "evan_revision" && (
          <>
            <Button
              disabled={busy || invalid}
              onClick={() => act("accept_revision")}
            >
              Setujui Revisi & Kirim Ulang ke Evan
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                reason("decline_revision", "Kembalikan ke Draft Emen")
              }
            >
              Perlu Revisi Lagi
            </Button>
          </>
        )}
        {member === "YUSIFA" && status === "pending_final" && (
          <>
            <Button
              disabled={busy || invalid}
              onClick={() => act("approve_final")}
            >
              Final Approval & Terbitkan
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                reason("reject_final", "Tolak & Kembalikan ke Emen")
              }
            >
              Tolak / Minta Revisi
            </Button>
          </>
        )}
      </div>
      {member === "EVAN" && status === "pending" && (
        <p className="mt-3 text-sm text-slate-600">
          Periksa tabel Detail Jadwal di bawah. Klik Ubah untuk menyesuaikan
          petugas.{" "}
          {schedule.requiresEmenReview
            ? "Perubahanmu wajib dikirim ke Emen, lalu kembali ke Evan untuk approval ulang."
            : "Jika mengubah jadwal, kirim revisinya ke Emen sebelum meneruskan approval."}
        </p>
      )}
      {member === "YUSIFA" &&
        status !== "pending_final" &&
        status !== "published" && (
          <p className="mt-3 text-sm text-amber-800">
            Belum masuk tahap final approval. Menunggu proses Emen dan Evan
            selesai.
          </p>
        )}
      {dialog && (
        <Modal title={dialog.title} close={() => setDialog(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!note.trim()) return;
              if (await act(dialog.action, { note: note.trim() }))
                setDialog(null);
            }}
          >
            <p className="text-sm text-slate-600">
              Alasan wajib diisi dan akan tersimpan dalam riwayat versi agar
              Emen tahu apa yang perlu diperbaiki.
            </p>
            <label className="block space-y-2">
              Alasan / catatan revisi
              <textarea
                required
                maxLength={500}
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <Button disabled={busy || !note.trim()} type="submit">
              {dialog.title}
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function ApprovalSteps({ status }: { status: string }) {
  const step =
    status === "published"
      ? 3
      : status === "pending_final"
        ? 2
        : status === "pending"
          ? 1
          : 0;
  return (
    <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
      <ol className="grid gap-2 text-sm sm:grid-cols-4">
        {[
          "Emen siapkan / revisi",
          "Review Evan",
          "Final approval Yusifa",
          "Terbit ke anggota",
        ].map((label, i) => (
          <li
            key={label}
            className={
              i === step ? "font-bold text-blue-800" : "text-slate-500"
            }
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-slate-600">
        Jika Yusifa meminta revisi: kembali ke Emen → review Evan ulang → final
        approval Yusifa. Anggota baru melihat jadwal setelah tahap akhir
        selesai.
      </p>
    </div>
  );
}
