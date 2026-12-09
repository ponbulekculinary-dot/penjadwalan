import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ayuExample,
  blankAvailability,
  buildAvailabilitySubmission,
  changeLocation,
  emptyWeek,
  selectedServices,
  serviceKey,
} from "./src/lib/availability-flow";
test("one Ayu submission combines independent hours and full-day OFF without restricting unselected weeks", () => {
  const value = buildAvailabilitySubmission(ayuExample());
  assert.equal(value.kind, "weekly");
  if (value.kind !== "weekly") throw Error("wrong kind");
  assert.deepEqual(
    value.rules.map((x) => x.date),
    ["2026-12-06", "2026-12-13", "2026-12-27"],
  );
  assert.deepEqual(
    new Set(value.rules[0].services.map(serviceKey)),
    new Set(["MOI|IR 1", "MOI|IR 2", "Tamsir|IR 1", "Tamsir|IR 2"]),
  );
  assert.deepEqual(
    new Set(value.rules[1].services.map(serviceKey)),
    new Set(["MOI|IR 3", "MOI|IR 4", "Tamsir|IR 3"]),
  );
  assert.deepEqual(value.rules[2], {
    date: "2026-12-27",
    mode: "off",
    services: [],
  });
  assert.equal(
    value.rules.some((x) => x.date === "2026-12-20"),
    false,
  );
  const draft = ayuExample();
  draft.weeks["2026-12-06"].mode = "off";
  assert.deepEqual(selectedServices(draft.weeks["2026-12-06"]), []);
  draft.weeks["2026-12-06"].mode = "limited";
  assert.equal(selectedServices(draft.weeks["2026-12-06"]).length, 4);
});
test("Tamsir has no afternoon service; location changes and custom selection cannot leak hidden services", () => {
  const changed = changeLocation(
    { ...emptyWeek(), location: "MOI", bands: ["afternoon", "evening"] },
    "Tamsir",
  );
  assert.deepEqual(changed.bands, ["evening"]);
  assert.deepEqual(selectedServices(changed).map(serviceKey), ["Tamsir|IR 3"]);
  const exact = {
    ...emptyWeek(),
    custom: true,
    services: ["MOI|IR 1", "Tamsir|IR 2"],
  };
  assert.deepEqual(selectedServices(exact).map(serviceKey), [
    "Tamsir|IR 2",
    "MOI|IR 1",
  ]);
  assert.deepEqual(
    selectedServices(changeLocation(exact, "MOI")).map(serviceKey),
    ["MOI|IR 1"],
  );
});
test("OFF paths need no session choices; incomplete or stale month selections cannot simulate a save", () => {
  const draft = blankAvailability();
  assert.throws(() => buildAvailabilitySubmission(draft), /jenis/);
  assert.equal(
    buildAvailabilitySubmission({ ...draft, kind: "month_off" }).kind,
    "month_off",
  );
  assert.throws(
    () => buildAvailabilitySubmission({ ...draft, kind: "weekly" }),
    /Minggu/,
  );
  assert.equal(
    buildAvailabilitySubmission({
      ...draft,
      kind: "weekly",
      weeks: { "2026-12-06": emptyWeek("off"), "2026-12-27": emptyWeek("off") },
    }).kind,
    "weekly",
  );
  assert.throws(
    () => buildAvailabilitySubmission({ ...ayuExample(), month: "2027-01" }),
    /bulan/,
  );
  assert.throws(
    () =>
      buildAvailabilitySubmission({
        ...draft,
        kind: "weekly",
        weeks: { "2026-12-06": emptyWeek() },
      }),
    /waktu/,
  );
});
