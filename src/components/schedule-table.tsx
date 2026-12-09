"use client";
import { CalendarDays, MapPin, Pencil } from "lucide-react";
import { SERVICE_RULES, type Slot } from "@/lib/scheduler";
import { assignmentKey } from "../../schedule-diff.js";
export const scheduleDate = (day: string, short = false) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("id-ID", {
    ...(short ? {} : { weekday: "long" }),
    day: "numeric",
    month: short ? "short" : "long",
    ...(short ? {} : { year: "numeric" }),
    timeZone: "Asia/Jakarta",
  });
export const scheduleTime = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
type Row = { x: Slot; i: number };
type Props = {
  rows: Row[];
  editable?: boolean;
  onEdit?: (index: number) => void;
  member?: string;
  baseline?: Slot[];
  caption?: string;
};
function MemberCell({
  row,
  editable,
  onEdit,
  member,
  baseline,
}: Props & { row: Row }) {
  const changed = baseline?.find(
    (s) => assignmentKey(s) === assignmentKey(row.x),
  );
  const isChanged = !!changed && changed.member !== row.x.member;
  const content = (
    <>
      <span
        className={
          row.x.member === member ? "font-bold text-blue-700" : "font-semibold"
        }
      >
        {row.x.member || "Kosong"}
      </span>
      {isChanged && (
        <span className="block text-[10px] font-medium text-amber-700">
          Diubah · sebelumnya {changed.member || "kosong"}
        </span>
      )}
      {row.x.member === member && (
        <span className="ml-1 text-[10px] font-medium text-blue-700">
          {" "}
          · Anda
        </span>
      )}
    </>
  );
  return editable ? (
    <button
      className="group flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left hover:bg-blue-50"
      aria-label={`Ubah ${row.x.member || "slot kosong"} · ${row.x.date} · ${row.x.location} ${row.x.service} · ${row.x.role}`}
      onClick={() => onEdit?.(row.i)}
    >
      <span>{content}</span>
      <Pencil size={13} className="shrink-0 text-blue-600" />
    </button>
  ) : (
    <div className="px-2 py-1">{content}</div>
  );
}
export function ScheduleTable(props: Props) {
  const dates = [...new Set(props.rows.map((r) => r.x.date))].sort();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="schedule-scroll overflow-x-auto rounded-2xl">
        <table className="schedule-readable schedule-daily min-w-[340px] sm:min-w-[640px]">
          <caption className="sr-only">
            {props.caption || "Jadwal pelayanan per tanggal dan sesi"}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="hidden sm:table-cell">
                Tanggal
              </th>
              <th scope="col">Lokasi & sesi ibadah</th>
              <th scope="col">Posisi</th>
              <th scope="col">Petugas</th>
            </tr>
          </thead>
          <tbody>
            {dates.flatMap((date) => {
              const dayRows = props.rows.filter((r) => r.x.date === date);
              const sessions = SERVICE_RULES.filter((rule) =>
                dayRows.some(
                  (r) =>
                    r.x.location === rule.location &&
                    r.x.service === rule.service,
                ),
              );
              const entries = sessions.flatMap((rule, g) => {
                const rows = dayRows.filter(
                  (r) =>
                    r.x.location === rule.location &&
                    r.x.service === rule.service,
                );
                return rows.map((row, n) => (
                  <tr
                    key={row.i}
                    className={g === 0 && n === 0 ? "schedule-day-start" : ""}
                  >
                    {g === 0 && n === 0 && (
                      <th
                        scope="rowgroup"
                        rowSpan={dayRows.length}
                        className="schedule-date-cell hidden sm:table-cell"
                      >
                        <CalendarDays size={16} />
                        <span>{scheduleDate(date)}</span>
                      </th>
                    )}
                    {n === 0 && (
                      <td rowSpan={rows.length} className="align-middle">
                        <div className="flex items-center gap-2 font-bold text-slate-800">
                          <MapPin size={15} className="text-blue-600" />
                          {rule.location}
                        </div>
                        <p className="mt-1 font-medium">{rule.service}</p>
                        <p className="mt-1 whitespace-nowrap text-xs text-slate-500">
                          {scheduleTime(rule.start)}–{scheduleTime(rule.end)}
                        </p>
                      </td>
                    )}
                    <td className="whitespace-nowrap font-medium">
                      {row.x.role}
                    </td>
                    <td
                      className={
                        row.x.member === props.member ? "bg-blue-50/60" : ""
                      }
                    >
                      <MemberCell {...props} row={row} />
                    </td>
                  </tr>
                ));
              });
              return [
                <tr key={date + "-heading"} className="sm:hidden">
                  <th
                    colSpan={3}
                    scope="rowgroup"
                    className="bg-blue-50! text-blue-900!"
                  >
                    {scheduleDate(date)}
                  </th>
                </tr>,
                ...entries,
              ];
            })}
          </tbody>
        </table>
      </div>
      {!props.rows.length && (
        <p className="p-6 text-sm text-slate-500">
          Belum ada jadwal sesuai pilihan ini.
        </p>
      )}
    </div>
  );
}
export function ScheduleMatrix(props: Props) {
  const dates = [...new Set(props.rows.map((r) => r.x.date))].sort();
  const locations = ["Tamsir", "MOI"].filter((location) =>
    props.rows.some((r) => r.x.location === location),
  );
  return (
    <div className="grid items-start gap-5 2xl:grid-cols-2">
      {locations.map((location) => (
        <section
          key={location}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <h3
            className={`px-4 py-3 text-base font-bold ${location === "Tamsir" ? "bg-blue-600 text-white" : "bg-indigo-600 text-white"}`}
          >
            {location}
            <span className="ml-2 text-xs font-normal opacity-90">
              Jadwal bulanan
            </span>
          </h3>
          <p className="border-b px-4 py-2 text-xs text-slate-500 sm:hidden">
            Geser ke samping untuk melihat Minggu berikutnya.
          </p>
          <div className="schedule-scroll overflow-x-auto">
            <table className="schedule-readable schedule-matrix min-w-[600px]">
              <caption className="sr-only">Jadwal bulanan {location}</caption>
              <thead>
                <tr>
                  <th scope="col" className="schedule-role-sticky">
                    Posisi
                  </th>
                  {dates.map((date) => (
                    <th key={date} scope="col" className="text-center">
                      <span className="block text-xs font-normal text-slate-500">
                        Minggu
                      </span>
                      {scheduleDate(date, true)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SERVICE_RULES.filter(
                  (rule) =>
                    rule.location === location &&
                    props.rows.some(
                      (r) =>
                        r.x.location === location &&
                        r.x.service === rule.service,
                    ),
                ).map((rule) => (
                  <MatrixSession
                    key={rule.service}
                    rule={rule}
                    dates={dates}
                    {...props}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {!locations.length && (
        <p className="rounded-xl border bg-white p-6 text-sm text-slate-500">
          Belum ada jadwal sesuai pilihan ini.
        </p>
      )}
    </div>
  );
}
function MatrixSession({
  rule,
  dates,
  ...props
}: Props & { rule: (typeof SERVICE_RULES)[number]; dates: string[] }) {
  return (
    <>
      <tr>
        <th
          colSpan={dates.length + 1}
          scope="rowgroup"
          className="bg-blue-50! text-blue-900!"
        >
          {rule.service}{" "}
          <span className="ml-2 text-xs font-normal">
            {scheduleTime(rule.start)}–{scheduleTime(rule.end)} WIB
          </span>
        </th>
      </tr>
      {rule.roles.map((role) => (
        <tr key={role}>
          <th
            scope="row"
            className="schedule-role-sticky whitespace-nowrap bg-white! text-xs"
          >
            {role}
          </th>
          {dates.map((date) => {
            const row = props.rows.find(
              (r) =>
                r.x.date === date &&
                r.x.location === rule.location &&
                r.x.service === rule.service &&
                r.x.role === role,
            );
            return (
              <td key={date} className="min-w-28 p-1!">
                {row ? (
                  <MemberCell {...props} row={row} />
                ) : (
                  <span className="block text-center text-slate-300">—</span>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
