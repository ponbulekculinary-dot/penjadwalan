"use client";
import { useState } from "react";
import { api, Card, Modal } from "./dashboard";
import { Button } from "./ui/button";
import { AvailabilityFlow } from "./availability-flow";
import { blankAvailability } from "@/lib/availability-flow";
type Data = Record<string, any>;
const dateText = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
export function AvailabilityForm({
  data,
  locks,
  reload,
  member,
}: {
  data: Data;
  locks: Data;
  reload: () => Promise<void>;
  member: string;
}) {
  const [error, setError] = useState("");
  const [lock, setLock] = useState("");
  const [initial] = useState(() => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(new Date());
    return {
      ...blankAvailability(),
      month:
        parts.find((x) => x.type === "year")!.value +
        "-" +
        parts.find((x) => x.type === "month")!.value,
    };
  });
  function fail(e: any) {
    setError(e.message);
    if (e.code === "SCHEDULE_MONTH_LOCKED") setLock(e.month || "");
  }
  return (
    <>
      <h2 className="mb-2 text-xl font-bold">Izin & Ketersediaan</h2>
      <p className="mb-6 text-sm text-slate-500">
        Pilih bulan, lalu atur OFF atau jam ibadah untuk setiap Minggu. Semua
        pilihan cukup sekali simpan.
      </p>
      <AvailabilityFlow
        initial={initial}
        simulation={false}
        memberName={member}
        onSave={async (_, value) => {
          if ((locks.lockedMonths || []).includes(value.month)) {
            setLock(value.month);
            throw Error(
              "Jadwal bulan ini sudah dibuat. Hubungi Emen untuk penyesuaian.",
            );
          }
          try {
            await api("availability-submission", value);
          } catch (e) {
            fail(e);
            throw e;
          }
          setError("");
          await reload();
        }}
      />
      {error && (
        <p
          role="alert"
          className="my-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <h2 id="riwayat-pengajuan" className="my-5 text-lg font-bold">
        Riwayat Ketersediaan & Izin
      </h2>
      <Card>
        {!(data.leaves || []).length && !(data.requests || []).length && (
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
      </Card>
      {lock && (
        <Modal title="Jadwal Sudah Dibuat" close={() => setLock("")}>
          <p>
            Jadwal bulan {lock} sudah dibuat. Hubungi Emen untuk penyesuaian
            jadwal secara manual.
          </p>
          <Button onClick={() => setLock("")}>Mengerti</Button>
        </Modal>
      )}
    </>
  );
}
