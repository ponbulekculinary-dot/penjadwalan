import { normalizedServices } from "./availability.js";
import { SERVICE_RULES, sundays, isUnavailable } from "./scheduler.js";
const key = (x) => `${x.location}|${x.service}`;
const json = (body, status = 200) => Response.json(body, { status });
const fail = (error, status = 400) => json({ error }, status);
const validDay = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !isNaN(Date.parse(value + "T12:00:00Z")) &&
  new Date(value + "T12:00:00Z").toISOString().slice(0, 10) === value;

// Caller runs this inside the shared PostgreSQL mutation transaction. D1 batch
// and database lock triggers also keep all dates atomic in the legacy runtime.
export async function saveServiceRules(data, member, db) {
  const { period, intent, month, location = "", note = "" } = data;
  if (
    !["month", "week", "session"].includes(period) ||
    !["only", "prefer", "unavailable"].includes(intent) ||
    !["", "MOI", "Tamsir"].includes(location) ||
    typeof note !== "string" ||
    note.length > 500
  )
    return fail("Periode, jenis pilihan, lokasi, atau catatan tidak valid.");
  let services, dates;
  try {
    services = normalizedServices(data.services);
  } catch (error) {
    return fail(error.message);
  }
  if (location && services.some((x) => x.location !== location))
    return fail("Sesi harus sesuai lokasi yang dipilih.");
  if (period === "month") {
    if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
      return fail("Pilih bulan yang valid.");
    dates = sundays(month);
  } else {
    dates = data.dates;
    if (
      !Array.isArray(dates) ||
      !dates.length ||
      dates.length > 31 ||
      dates.some((x) => !validDay(x)) ||
      new Set(dates).size !== dates.length
    )
      return fail("Pilih 1–31 tanggal berbeda yang valid.");
    if (
      period === "week" &&
      dates.some((x) => new Date(x + "T12:00:00Z").getUTCDay() !== 0)
    )
      return fail("Per Minggu hanya menerima tanggal hari Minggu.");
    if (period === "session" && dates.length !== 1)
      return fail(
        "Per Sesi memakai satu tanggal. Gunakan Per Minggu untuk beberapa tanggal Minggu.",
      );
    if (period === "session" && services.length !== 1)
      return fail("Per Sesi memakai satu sesi ibadah.");
  }
  const blocked = [];
  for (const day of dates)
    if (
      await db
        .prepare("SELECT month FROM schedule_month_locks WHERE month=?")
        .bind(day.slice(0, 7))
        .first()
    )
      blocked.push(day);
  if (blocked.length)
    return json(
      {
        error: "Jadwal Sudah Dibuat",
        code: "SCHEDULE_MONTH_LOCKED",
        month: blocked[0].slice(0, 7),
        blockedDates: blocked,
      },
      409,
    );
  const availability = (
    await db
      .prepare("SELECT * FROM availability WHERE member=?")
      .bind(member)
      .all()
  ).results;
  const requests = (
    await db.prepare("SELECT * FROM requests WHERE member=?").bind(member).all()
  ).results;
  const writes = [];
  if (intent === "prefer") {
    for (const day of dates)
      for (const service of services) {
        if (isUnavailable(member, { date: day, ...service }, availability))
          return fail(
            "Preferensi bertentangan dengan ketersediaan pada " + day + ".",
            409,
          );
        if (requests.some((x) => x.day === day && key(x) === key(service)))
          return fail(
            "Preferensi yang sama sudah tercatat pada " + day + ".",
            409,
          );
        writes.push(
          db
            .prepare(
              "INSERT INTO requests(member,day,location,service,note,created) VALUES (?,?,?,?,?,?)",
            )
            .bind(
              member,
              day,
              service.location,
              service.service,
              note,
              Date.now(),
            ),
        );
      }
  } else {
    const allowed =
      intent === "unavailable"
        ? SERVICE_RULES.filter(
            (x) => !services.some((s) => key(s) === key(x)),
          ).map(({ location, service }) => ({ location, service }))
        : services;
    const rules =
      period === "month"
        ? [
            {
              kind: allowed.length ? "month_services" : "month_off",
              day: "",
              month,
            },
          ]
        : dates.map((day) => ({
            kind: allowed.length ? "day_services" : "day",
            day,
            month: "",
          }));
    for (const rule of rules) {
      const existing = availability.find((x) =>
        period === "month"
          ? x.kind === "month_services" && x.month === month
          : x.kind === "day_services" && x.day === rule.day,
      );
      if (
        availability.some(
          (x) =>
            x.id !== existing?.id &&
            (period === "month"
              ? x.kind === "month_off" && x.month === month
              : x.kind === "day" && x.day === rule.day),
        )
      )
        return fail(
          "Ada izin/OFF yang sudah tercatat. Hapus aturan tersebut sebelum mengganti ketersediaan.",
          409,
        );
      const entry = { ...rule, member, services_json: JSON.stringify(allowed) };
      if (
        requests.some((x) =>
          isUnavailable(
            member,
            { date: x.day, location: x.location, service: x.service },
            [entry],
          ),
        )
      )
        return fail(
          "Ada preferensi yang bertentangan. Hapus preferensi tersebut terlebih dahulu.",
          409,
        );
      if (existing)
        writes.push(
          db
            .prepare(
              "UPDATE availability SET kind=?,services_json=?,note=? WHERE id=? AND member=?",
            )
            .bind(rule.kind, entry.services_json, note, existing.id, member),
        );
      else
        writes.push(
          db
            .prepare(
              "INSERT INTO availability(member,kind,day,month,location,note,created,services_json) VALUES (?,?,?,?,?,?,?,?)",
            )
            .bind(
              member,
              rule.kind,
              rule.day,
              rule.month,
              "",
              note,
              Date.now(),
              entry.services_json,
            ),
        );
    }
  }
  await db.batch(writes);
  return json({ ok: true, dates: dates.length, records: writes.length }, 201);
}
