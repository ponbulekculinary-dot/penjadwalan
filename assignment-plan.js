import {
  MEMBER_ROLES,
  isUnavailable,
  dailyLocationChanges,
} from "./scheduler.js";
const position = (s) => [s.date, s.location, s.service, s.role].join("|");
const legKey = (a, b, member) =>
  JSON.stringify([member, ...[position(a), position(b)].sort()]);
export function assignmentFeedback(slots, availability = []) {
  const hard = [],
    warnings = [];
  for (const [index, slot] of slots.entries()) {
    if (!slot.member) {
      hard.push({ index, message: "Slot kosong" });
      continue;
    }
    const others = slots.filter(
      (s, i) => i !== index && s.member === slot.member && s.date === slot.date,
    );
    let message = "";
    if (!MEMBER_ROLES[slot.member]?.includes(slot.role))
      message = "Role tidak sesuai";
    else if (isUnavailable(slot.member, slot, availability))
      message = "Izin atau batasan ketersediaan";
    else if (others.some((s) => s.start < slot.end && slot.start < s.end))
      message = "Jam ibadah bertabrakan";
    else if (dailyLocationChanges(slot.member, slot, others) > 1)
      message = "Maksimal satu kali pindah lokasi per hari";
    if (message) hard.push({ index, message });
    for (let other = index + 1; other < slots.length; other++) {
      const target = slots[other];
      if (
        target.member !== slot.member ||
        target.date !== slot.date ||
        target.location === slot.location
      )
        continue;
      if (slot.start < target.end && target.start < slot.end) continue;
      const gap =
        slot.start >= target.end
          ? slot.start - target.end
          : target.start - slot.end;
      if (gap >= 60) continue;
      const key = legKey(slot, target, slot.member);
      const confirmation = [slot, target]
        .flatMap((s) => s.travelExceptions || [])
        .find((x) => x.key === key && x.actor && x.note);
      const acknowledged = !!confirmation;
      warnings.push({
        key,
        indices: [index, other],
        member: slot.member,
        gap,
        acknowledged,
        confirmation: confirmation
          ? { actor: confirmation.actor, note: confirmation.note }
          : null,
        message: `${slot.member}: jeda ${gap} menit antara ${slot.location} ${slot.service} dan ${target.location} ${target.service} pada ${slot.date} (acuan 60 menit).`,
      });
    }
  }
  return { hard, warnings };
}
export function planAssignments(
  slots,
  changes,
  availability = [],
  options = {},
) {
  if (
    !Array.isArray(changes) ||
    !changes.length ||
    changes.length > 200 ||
    new Set(changes.map((x) => x.index)).size !== changes.length ||
    changes.some(
      (x) =>
        !Number.isInteger(x.index) ||
        !slots[x.index] ||
        (x.member !== null && !Object.hasOwn(MEMBER_ROLES, x.member)),
    )
  )
    throw Error("Pilih perubahan petugas yang valid dan berbeda.");
  if (options.scope) {
    const { date, location, service } = options.scope;
    if (
      typeof date !== "string" || typeof location !== "string" ||
      typeof service !== "string" ||
      changes.some(({ index }) => slots[index].date !== date ||
        slots[index].location !== location || slots[index].service !== service)
    ) {
      throw Error("Perubahan ditolak: ada petugas dari sesi lain. Muat ulang jadwal dan pilih sesi yang benar.");
    }
  }
  const next = slots.map((s) => ({
    ...s,
    travelExceptions: [...(s.travelExceptions || [])],
  }));
  const affected = new Set();
  for (const change of changes) {
    affected.add(slots[change.index].member);
    affected.add(change.member);
    next[change.index].member = change.member;
  }
  const feedback = assignmentFeedback(next, availability);
  const warnings = feedback.warnings.filter(
    (x) => affected.has(x.member) && !x.acknowledged,
  );
  if (warnings.length && options.acknowledgeTravel) {
    const note = String(options.note || "").trim();
    if (!note || note.length > 500 || !options.actor)
      throw Error(
        "Isi catatan pertimbangan jeda lokasi (maksimal 500 karakter).",
      );
    for (const warning of warnings)
      for (const index of warning.indices)
        next[index].travelExceptions.push({
          key: warning.key,
          actor: options.actor,
          note,
        });
  }
  const valid = new Set(feedback.warnings.map((x) => x.key));
  for (const slot of next)
    slot.travelExceptions = slot.travelExceptions.filter((x) =>
      valid.has(x.key),
    );
  return next;
}
