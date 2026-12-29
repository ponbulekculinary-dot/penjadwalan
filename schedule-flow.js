export const REVIEWERS = ["EMEN", "EVAN", "YUSIFA"];
export const MANUAL_ACTIONS = ["assign", "plan", "swap", "rotate"];
export function scheduleActorAllowed(member, action) {
  if (MANUAL_ACTIONS.includes(action)) return ["EMEN", "EVAN"].includes(member);
  if (["approve", "reject", "send_revision"].includes(action))
    return member === "EVAN";
  if (["approve_final", "reject_final"].includes(action))
    return member === "YUSIFA";
  return (
    [
      "generate",
      "preview_generate",
      "submit",
      "revise",
      "accept_revision",
      "decline_revision",
    ].includes(action) && member === "EMEN"
  );
}
export function scheduleTransition(
  member,
  action,
  status,
  requiresEmenReview = false,
) {
  if (!scheduleActorAllowed(member, action))
    throw Error("Akun ini tidak boleh melakukan tindakan jadwal tersebut.");
  if (status === "published") throw Error("Jadwal sudah final dan dikunci.");
  if (action === "generate" || action === "preview_generate") {
    if (status && !["draft"].includes(status))
      throw Error("Jadwal sedang dalam proses review.");
    return "draft";
  }
  if (MANUAL_ACTIONS.includes(action)) {
    if (
      (member === "EVAN" && !["draft", "pending"].includes(status)) ||
      (member === "EMEN" &&
        !["draft", "pending", "evan_revision"].includes(status))
    )
      throw Error("Jadwal sedang terkunci pada tahap approval ini.");
    return status === "evan_revision" ? "draft" : status;
  }
  const steps = {
    submit: ["draft", "pending"],
    approve: ["pending", "pending_final"],
    reject: ["pending", "draft"],
    send_revision: ["pending", "evan_revision"],
    accept_revision: ["evan_revision", "pending"],
    decline_revision: ["evan_revision", "draft"],
    approve_final: ["pending_final", "published"],
    reject_final: ["pending_final", "draft"],
  };
  const step = steps[action];
  if (!step || status !== step[0])
    throw Error("Tahap review sudah berubah. Muat ulang jadwal.");
  if (action === "approve" && requiresEmenReview)
    throw Error(
      "Perubahan Evan harus dikirim ke Emen untuk diperiksa sebelum approval ulang.",
    );
  return step[1];
}
