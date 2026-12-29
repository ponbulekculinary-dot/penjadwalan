"use client";
import { useState } from "react";
import {
  assignmentFeedback,
  MEMBER_ROLES,
  type Slot,
  type Availability,
} from "@/lib/scheduler";
import { Button } from "./ui/button";
type Change = { index: number; member: string | null };
const time = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export function AssignmentPlanner({
  slots,
  index,
  availability,
  busy,
  onSave,
}: {
  slots: Slot[];
  index: number;
  availability: Availability[];
  busy: boolean;
  onSave: (data: {
    changes: Change[];
    scope: { date: string; location: string; service: string };
    acknowledgeTravel: boolean;
    note: string;
  }) => void;
}) {
  const [member, setMember] = useState(slots[index].member || "");
  const [moves, setMoves] = useState<Record<number, string>>({});
  const [ack, setAck] = useState(false);
  const [note, setNote] = useState(
    `Penyesuaian manual pada ${slots[index].location} ${slots[index].service} tanggal ${slots[index].date}.`,
  );
  const selected = slots[index];
  const sessionLabel = `${selected.location} ${selected.service}`;
  const isSameSession = (slot: Slot) =>
    slot.date === selected.date &&
    slot.location === selected.location &&
    slot.service === selected.service;
  const scope = { date: selected.date, location: selected.location, service: selected.service };
  const primary: Change = { index, member: member || null };
  const primaryChanged = primary.member !== slots[index].member;
  const extraChanges: Change[] = Object.entries(moves)
    .map(([i, name]) => ({ index: Number(i), member: name || null }))
    .filter((change) => isSameSession(slots[change.index]) &&
      change.member !== slots[change.index].member);
  // Only a selection explicitly made by the editor is a proposed change.
  // Keep an unchanged primary only for recording an optional travel confirmation.
  const changes: Change[] = [
    ...(primaryChanged ? [primary] : []),
    ...extraChanges,
  ];
  const proposed = slots.map((s) => ({ ...s }));
  for (const change of changes) proposed[change.index].member = change.member;
  const affected = new Set(
    (changes.length ? changes : [primary]).flatMap((x) => [
      slots[x.index].member,
      x.member,
    ]),
  );
  const feedback = assignmentFeedback(proposed, availability);
  const hard = feedback.hard.filter(
    (x) => proposed[x.index].member && affected.has(proposed[x.index].member),
  );
  const warnings = feedback.warnings.filter((x) => affected.has(x.member));
  const unacknowledged = warnings.filter((x) => !x.acknowledged);
  const team = slots
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => i !== index && isSameSession(s));
  const related = slots
    .map((s, i) => ({ s, i }))
    .filter(
      ({ s, i }) =>
        i !== index &&
        !isSameSession(s) &&
        s.member === member &&
        s.date === slots[index].date,
    );
  const otherDays = slots.filter(
    (s, i) =>
      i !== index && s.member === member && s.date !== slots[index].date,
  );
  const candidates = (_i: number) => Object.keys(MEMBER_ROLES);
  function assessment(i: number, name: string, base = proposed) {
    const trial = base.map((s, n) =>
      n === i ? { ...s, member: name } : s,
    );
    const report = assignmentFeedback(trial, availability);
    return (
      report.hard.find(
        (x) => trial[x.index].member === name && trial[x.index].date === trial[i].date,
      )?.message ||
      report.warnings.find(
        (x) => x.member === name && x.indices.some((n) => trial[n].date === trial[i].date),
      )?.message ||
      ""
    );
  }
  function selectMember(name: string) {
    setMember(name);
    // The other roles in this session stay selected when the primary person changes.
    setAck(false);
    setNote(
      `Penyesuaian manual: ${name || "Slot kosong"} menggantikan ${slots[index].member || "slot kosong"} di ${slots[index].location} ${slots[index].service} pada ${slots[index].date}.`,
    );
  }
  function selectExtra(i: number, name: string) {
    if (!isSameSession(slots[i])) return;
    setMoves((previous) => {
      const next = { ...previous };
      if (name === (slots[i].member || "")) delete next[i];
      else next[i] = name;
      return next;
    });
    setAck(false);
  }
  const mainSuggestions = candidates(index)
    .filter((name) => name !== slots[index].member && !assessment(index, name, slots))
    .sort((a, b) => slots.filter((s) => s.member === a).length - slots.filter((s) => s.member === b).length);
  const canConfirm = ack && unacknowledged.length > 0;
  const missingNote = canConfirm && !note.trim();
  function savePrimary() {
    onSave({
      changes: [primary],
      scope,
      acknowledgeTravel: extraChanges.length === 0 && ack,
      note,
    });
  }
  function saveTeam() {
    onSave({
      changes: changes.length ? changes : [primary],
      scope,
      acknowledgeTravel: ack,
      note,
    });
  }
  return (
    <div className="mt-4 space-y-4">
      <label className="block space-y-2">
        Ganti Petugas · {selected.role} · {sessionLabel}
        <span className="block text-sm text-slate-500">
          {selected.date} · {time(selected.start)}–{time(selected.end)}
        </span>
        <select aria-label="Ganti Petugas"
          value={member}
          onChange={(e) => selectMember(e.target.value)}
        >
          <option value="">Slot kosong</option>
          {candidates(index).map((name) => (
            <option key={name} value={name}>
              {name}
              {assessment(index, name, slots) ? " · Perlu penyesuaian" : " · Tersedia"}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-slate-600">
        Semua nama bisa dipilih. Saran hanya informasi, tidak wajib diikuti.
      </p>
      {!!mainSuggestions.length && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Saran petugas:</span>
          {mainSuggestions.slice(0, 3).map((name) => (
            <Button key={name} variant="outline" onClick={() => selectMember(name)}>
              {name}
            </Button>
          ))}
        </div>
      )}
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm">
        <p>
          {selected.role} · {sessionLabel}: {selected.member || "Kosong"} →{" "}
          <b>{member || "Kosong"}</b>
        </p>
        <Button
          className="mt-2"
          disabled={busy || !primaryChanged || (extraChanges.length === 0 && missingNote)}
          onClick={savePrimary}
        >
          Simpan {selected.role} di {sessionLabel} saja
        </Button>
        <p className="mt-2 text-slate-600">Posisi dan sesi lain tidak akan berubah.</p>
      </div>
      {!!team.length && (
        <details className="rounded-xl border border-blue-100 bg-blue-50 p-3">
          <summary className="cursor-pointer font-semibold">
            Ubah satu tim · {slots[index].location} {slots[index].service}
          </summary>
          <p className="mt-2 text-sm text-slate-600">
            Ubah petugas untuk posisi lain pada sesi yang sama (opsional).
            Posisi yang tidak diubah tetap seperti semula.
          </p>
          {team.map(({ s, i }) => {
            const teammate = moves[i] ?? s.member ?? "";
            return (
              <div key={i} className="mt-3 space-y-2 rounded-lg bg-white p-3 text-sm">
                <label className="block space-y-2">
                  {s.role}
                  <select
                    aria-label={`Petugas tim ${s.role}`}
                    value={teammate}
                    onChange={(e) => selectExtra(i, e.target.value)}
                  >
                    <option value="">Slot kosong</option>
                    {candidates(i).map((name) => (
                      <option key={name} value={name}>
                        {name}{assessment(i, name) ? " · Perlu penyesuaian" : " · Tersedia"}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  variant="outline"
                  disabled={busy || !member || !teammate || member === teammate}
                  onClick={() => {
                    selectMember(teammate);
                    selectExtra(i, member);
                  }}
                >
                  Tukar posisi {slots[index].role} ↔ {s.role}
                </Button>
              </div>
            );
          })}
        </details>
      )}
      {member && (
        <section className="rounded-xl border border-blue-100 bg-blue-50 p-3">
          <h3 className="font-semibold">
            Jadwal {member} pada {slots[index].date}
          </h3>
          <p className="mt-1 text-sm">
            Tugas baru: {slots[index].location} {slots[index].service} ·{" "}
            {time(slots[index].start)}–{time(slots[index].end)} ·{" "}
            {slots[index].role}
          </p>
          {!related.length && (
            <p className="mt-3 text-sm text-slate-600">
              Tidak ada tugas lain di luar sesi ini pada hari tersebut.
            </p>
          )}
          {!!related.length && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                Lihat tugas di sesi lain ({related.length}) · informasi saja
              </summary>
              {related.map(({ s, i }) => (
                <p key={i} className="mt-2 rounded-lg bg-white p-3">
                  {s.location} {s.service} · {time(s.start)}–{time(s.end)} · {s.role}
                </p>
              ))}
              <p className="mt-2 text-slate-600">
                Untuk mengubah tugas di sesi lain, buka sesi tersebut dari tabel
                atau gunakan tab Tukar Petugas. Perubahan di sini tidak mengubah sesi lain.
              </p>
            </details>
          )}
          {!!otherDays.length && (
            <details className="mt-3 text-sm">
              <summary>
                Tugas {member} pada tanggal lain ({otherDays.length})
              </summary>
              {otherDays.map((s, i) => (
                <p key={i} className="mt-2">
                  {s.date} · {s.location} {s.service} · {time(s.start)}–
                  {time(s.end)} · {s.role}
                </p>
              ))}
            </details>
          )}
        </section>
      )}
      {!!hard.length && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
        >
          <b>Catatan untuk diperbaiki sebelum final:</b>
          {hard.map((x) => (
            <p key={x.index} className="mt-2">
              {proposed[x.index].member} · {proposed[x.index].location}{" "}
              {proposed[x.index].service}: {x.message}
            </p>
          ))}
        </div>
      )}
      {!!warnings.length && (
        <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <b>Catatan jeda pindah lokasi</b>
          {warnings.map((x) => (
            <p key={x.key}>
              {x.message}
              {x.acknowledged ? " Sudah dikonfirmasi sebelumnya." : ""}
            </p>
          ))}
          {!!unacknowledged.length && (
            <>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                />
                Konfirmasi jeda ini untuk peninjauan final; susunan tetap bisa
                disimpan sebagai draft tanpa konfirmasi.
              </label>
              <label className="block space-y-2">
                Catatan pertimbangan
                <textarea
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Misalnya: Andre sudah dikonfirmasi untuk backup Agus dan perpindahan lokasi sudah diatur."
                />
              </label>
            </>
          )}
        </div>
      )}
      <section className="rounded-xl border p-3 text-sm">
        <h3 className="font-semibold">Perubahan yang akan disimpan</h3>
        {!changes.length && <p className="mt-2 text-slate-500">Belum ada perubahan petugas.</p>}
        {changes.map((x) => (
            <p key={x.index} className="mt-2">
              {slots[x.index].date} · {slots[x.index].location}{" "}
              {slots[x.index].service} · {slots[x.index].role}:{" "}
              {slots[x.index].member || "Kosong"} →{" "}
              <b>{x.member || "Kosong"}</b>
            </p>
          ))}
      </section>
      {extraChanges.length > 0 && (
        <Button disabled={busy || missingNote} onClick={saveTeam}>
          Simpan satu tim · {sessionLabel}
        </Button>
      )}
      {changes.length === 0 && canConfirm && (
        <Button disabled={busy || missingNote} onClick={saveTeam}>
          Simpan Konfirmasi Jeda
        </Button>
      )}
      <p className="text-sm text-slate-500">
        Draft boleh disimpan meskipun masih ada bentrok, izin, atau posisi yang
        perlu disesuaikan. Catatan tersebut harus diperiksa sebelum jadwal
        difinalkan.
      </p>
    </div>
  );
}
