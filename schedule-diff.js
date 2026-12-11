export const assignmentKey = (s) =>
  [s.date, s.location, s.service, s.role].join("|");
const clean = (s) =>
  s
    ? {
        date: s.date,
        location: s.location,
        service: s.service,
        start: s.start,
        end: s.end,
        role: s.role,
        member: s.member,
      }
    : null;
export function assignmentChanges(before = [], after = []) {
  const left = new Map((before || []).map((s) => [assignmentKey(s), s]));
  const right = new Map((after || []).map((s) => [assignmentKey(s), s]));
  return [...new Set([...left.keys(), ...right.keys()])].flatMap((key) => {
    const a = left.get(key),
      b = right.get(key);
    return a && b && a.member === b.member
      ? []
      : [{ key, before: clean(a), after: clean(b) }];
  });
}
export function snapshotDraft(value) {
  try {
    const data = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(data?.draft)
      ? data.draft
      : Array.isArray(data?.published)
        ? data.published
        : [];
  } catch {
    return [];
  }
}
export function historyView(rows) {
  return rows.map(
    ({ revision, actor, action, created, before_json, after_json }) => ({
      revision,
      actor,
      action,
      created,
      status: (() => {
        try {
          return JSON.parse(after_json)?.status || null;
        } catch {
          return null;
        }
      })(),
      note: (() => {
        try {
          return JSON.parse(after_json)?.approvalNote || null;
        } catch {
          return null;
        }
      })(),
      changes: assignmentChanges(
        snapshotDraft(before_json),
        snapshotDraft(after_json),
      ),
    }),
  );
}
