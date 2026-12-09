import { SERVICE_RULES, sundays } from "./scheduler";
export type Band = "morning" | "afternoon" | "evening";
export type ChoiceKind = "" | "month_off" | "weekly";
export type Location = "" | "MOI" | "Tamsir";
export type WeekChoice = {
  mode: "off" | "limited";
  location: Location;
  bands: Band[];
  custom: boolean;
  services: string[];
};
export type AvailabilityDraft = {
  month: string;
  kind: ChoiceKind;
  weeks: Record<string, WeekChoice>;
  note: string;
};
export const BANDS: Array<{ id: Band; label: string }> = [
  { id: "morning", label: "Pagi" },
  { id: "afternoon", label: "Siang" },
  { id: "evening", label: "Sore" },
];
export const serviceKey = (s: { location: string; service: string }) =>
  s.location + "|" + s.service;
export const serviceBand = (s: { location: string; service: string }): Band =>
  ["IR 1", "IR 2"].includes(s.service)
    ? "morning"
    : s.location === "MOI" && s.service === "IR 3"
      ? "afternoon"
      : "evening";
export const bandServices = (band: Band, location: Location) =>
  SERVICE_RULES.filter(
    (s) => (!location || s.location === location) && serviceBand(s) === band,
  );
export const emptyWeek = (
  mode: WeekChoice["mode"] = "limited",
): WeekChoice => ({
  mode,
  location: "",
  bands: [],
  custom: false,
  services: [],
});
export function selectedServices(week: WeekChoice) {
  if (week.mode === "off") return [];
  return SERVICE_RULES.filter(
    (s) =>
      (!week.location || week.location === s.location) &&
      (week.custom
        ? week.services.includes(serviceKey(s))
        : week.bands.includes(serviceBand(s))),
  );
}
export function changeLocation(
  week: WeekChoice,
  location: Location,
): WeekChoice {
  return {
    ...week,
    location,
    bands: week.bands.filter((band) => bandServices(band, location).length > 0),
    services: week.services.filter(
      (s) => !location || s.startsWith(location + "|"),
    ),
  };
}
export function blankAvailability(): AvailabilityDraft {
  return { month: "2026-12", kind: "", weeks: {}, note: "" };
}
export function ayuExample(): AvailabilityDraft {
  return {
    month: "2026-12",
    kind: "weekly",
    weeks: {
      "2026-12-06": {
        ...emptyWeek(),
        bands: ["morning"],
      },
      "2026-12-13": { ...emptyWeek(), bands: ["afternoon", "evening"] },
      "2026-12-27": emptyWeek("off"),
    },
    note: "",
  };
}
export function buildAvailabilitySubmission(draft: AvailabilityDraft) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(draft.month))
    throw Error("Pilih bulan terlebih dahulu.");
  if (!["month_off", "weekly"].includes(draft.kind))
    throw Error("Pilih jenis pengajuan terlebih dahulu.");
  if (draft.note.length > 500) throw Error("Catatan maksimal 500 karakter.");
  if (draft.kind === "month_off")
    return {
      kind: "month_off" as const,
      month: draft.month,
      note: draft.note.trim(),
    };
  const dates = Object.keys(draft.weeks).sort();
  const allowed = sundays(draft.month);
  if (!dates.length) throw Error("Pilih minimal satu Minggu.");
  if (dates.some((date) => !allowed.includes(date)))
    throw Error("Pilihan Minggu harus berada di bulan yang dipilih.");
  const rules = dates.map((date) => {
    if (draft.weeks[date].mode === "off")
      return { date, mode: "off" as const, services: [] };
    const services = selectedServices(draft.weeks[date]).map(
      ({ location, service }) => ({ location, service }),
    );
    if (!services.length)
      throw Error(
        `Pilih waktu atau sesi ibadah untuk Minggu ke-${allowed.indexOf(date) + 1}.`,
      );
    return { date, mode: "limited" as const, services };
  });
  return {
    kind: "weekly" as const,
    month: draft.month,
    rules,
    note: draft.note.trim(),
  };
}
export type AvailabilitySubmission = ReturnType<
  typeof buildAvailabilitySubmission
>;
