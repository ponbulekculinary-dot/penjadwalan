import { prisma } from "../src/lib/db";
const url = new URL(process.env.DATABASE_URL || "");
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/frame" ||
  process.env.FRAME_RESET_LOCAL !== "yes"
)
  throw Error("Explicit isolated localhost fixture reset only");
await prisma.$transaction(async (tx) => {
  await tx.$executeRawUnsafe(
    "TRUNCATE availability,requests,cash,schedules,schedule_history,schedule_month_locks,exchange_requests,sessions RESTART IDENTITY",
  );
  await tx.user.updateMany({ data: { schedule_active: 1 } });
  await tx.appMeta.update({
    where: { key: "availability_revision" },
    data: { value: 0 },
  });
});
await prisma.$disconnect();
console.log("Isolated local fixtures reset.");
