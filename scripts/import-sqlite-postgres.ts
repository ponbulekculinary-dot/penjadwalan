import { DatabaseSync } from "node:sqlite";
import { resolve, relative } from "node:path";
import { statSync } from "node:fs";
import "dotenv/config";
import {PrismaClient} from "@prisma/client";
import {PrismaPg} from "@prisma/adapter-pg";
const connection=process.env.DIRECT_URL||process.env.DATABASE_URL;
if(!connection)throw Error("DIRECT_URL is required for database import");
if(!process.env.DIRECT_URL&&!['localhost','127.0.0.1'].includes(new URL(connection).hostname))throw Error("Use DIRECT_URL for remote imports");
const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:connection})});
// Run against a PRIVATE backup outside the repository. Dry-run by default.
const source = process.argv[2];
if (!source)
  throw Error(
    "Usage: tsx scripts/import-sqlite-postgres.ts /private/backup.sqlite [--apply]",
  );
const path = resolve(source),
  within = relative(process.cwd(), path);
if (!within.startsWith(".."))
  throw Error("Store the private backup outside this repository");
statSync(path);
const sqlite = new DatabaseSync(path, { readOnly: true });
const tables = [
  "users",
  "sessions",
  "availability",
  "requests",
  "cash",
  "schedules",
  "app_meta",
  "schedule_history",
  "schedule_month_locks",
  "exchange_requests",
];
const rows = Object.fromEntries(
  tables.map((table) => [
    table,
    sqlite.prepare(`SELECT * FROM ${table}`).all(),
  ]),
);
sqlite.close();
const ids = new Set(rows.users.map((x) => String(x.name)));
for (const table of [
  "availability",
  "requests",
  "cash",
  "sessions",
  "exchange_requests",
])
  for (const row of rows[table])
    if (!ids.has(String(row.member))) throw Error(`Orphan member in ${table}`);
for (const table of ["availability", "schedules", "schedule_history"])
  for (const row of rows[table])
    for (const field of [
      "services_json",
      "draft_json",
      "published_json",
      "before_json",
      "after_json",
    ])
      if (row[field]) JSON.parse(String(row[field]));
for (const row of rows.users)
  if (
    row.password_hash &&
    !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(String(row.password_hash))
  )
    throw Error("Unsupported password hash format; refusing to reset it");
await prisma.$transaction(
  async (tx) => {
    await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(740031)");
    for (const table of tables.filter(
      (x) => !["users", "app_meta"].includes(x),
    )) {
      const result = await tx.$queryRawUnsafe<Array<{ n: bigint }>>(
        `SELECT count(*)::bigint n FROM ${table}`,
      );
      if (result[0].n !== 0n)
        throw Error(
          "Target must be pristine; import refused without overwriting data",
        );
    }
    if ((await tx.user.findMany()).some((x) => x.password_hash !== null))
      throw Error("Target accounts already provisioned; import refused");
    if (!process.argv.includes("--apply")) {
      console.log(
        "Dry-run valid. Record counts:",
        Object.fromEntries(tables.map((t) => [t, rows[t].length])),
      );
      return;
    }
    await tx.$executeRawUnsafe("SELECT set_config('frame.import','on',true)");
    // Source IDs and hashes remain intact; existing null-password baseline rows are not real accounts.
    for (const row of rows.users)
      await tx.user.upsert({
        where: { name: String(row.name) },
        create: {
          name: String(row.name),
          password_hash: row.password_hash ? String(row.password_hash) : null,
          schedule_active: Number(row.schedule_active ?? 1),
        },
        update: {
          password_hash: row.password_hash ? String(row.password_hash) : null,
          schedule_active: Number(row.schedule_active ?? 1),
        },
      });
    for (const table of tables.filter((t) => t !== "users")) {
      if (table === "app_meta")
        await tx.$executeRawUnsafe("DELETE FROM app_meta");
      const columns = await tx.$queryRawUnsafe<Array<{ column_name: string }>>(
        "SELECT column_name::text AS column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=$1",
        table,
      );
      const allowed = new Set(columns.map((x) => x.column_name));
      for (const row of rows[table]) {
        const keys = Object.keys(row).filter((k) => allowed.has(k));
        if (Object.keys(row).some((k) => !allowed.has(k)))
          throw Error(`Unknown source columns in ${table}`);
        await tx.$executeRawUnsafe(
          `INSERT INTO ${table} (${keys.map((k) => '"' + k + '"').join(",")}) VALUES (${keys.map((_, i) => "$" + (i + 1)).join(",")})`,
          ...keys.map((k) => row[k]),
        );
      }
      if (columns.some((x) => x.column_name === "id"))
        await tx.$executeRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('${table}','id'),COALESCE((SELECT MAX(id) FROM ${table}),1),EXISTS(SELECT 1 FROM ${table}))`,
        );
    }
    // Older backups may have generated schedules but no explicit lock row.
    await tx.$executeRawUnsafe(
      "INSERT INTO schedule_month_locks SELECT month,COALESCE(generated_at,0) FROM schedules WHERE draft_json IS NOT NULL ON CONFLICT DO NOTHING",
    );
    for (const table of tables.filter((t) => t !== "users")) {
      const result = await tx.$queryRawUnsafe<Array<{ n: bigint }>>(
        `SELECT count(*)::bigint n FROM ${table}`,
      );
      if (
        table !== "schedule_month_locks" &&
        Number(result[0].n) !== rows[table].length
      )
        throw Error(`Count mismatch in ${table}`);
    }
    console.log(
      "Private backup imported atomically; IDs, hashes and history retained.",
    );
  },
  { timeout: 120000 },
);
await prisma.$disconnect();
