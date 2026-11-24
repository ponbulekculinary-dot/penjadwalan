import type { Prisma } from "@prisma/client";
function normalize(value: unknown): any {
  if (typeof value === "bigint") return Number(value);
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, normalize(v)]),
    );
  return value;
}
// Transitional D1-shaped query boundary. SQL is exclusively repository-owned;
// user input is always bound as a parameter, never interpolated into SQL.
export function postgresDB(tx: Prisma.TransactionClient) {
  const prepare = (original: string) => {
    let values: unknown[] = [];
    let sql = original;
    if (sql.includes("sqlite_master"))
      sql = sql
        .replace(
          /SELECT name FROM sqlite_master WHERE type='table'/,
          "SELECT tablename::text AS name FROM pg_tables WHERE schemaname=current_schema()",
        )
        .replace(/\bname IN/, "tablename IN");
    if (sql === "PRAGMA table_info(availability)")
      sql =
        "SELECT column_name::text AS name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='availability'";
    let index = 0;
    sql = sql.replace(/\?/g, () => "$" + ++index);
    return {
      bind(...args: unknown[]) {
        values = args;
        return this;
      },
      async first() {
        const rows = await tx.$queryRawUnsafe<unknown[]>(sql, ...values);
        return normalize(rows[0] ?? null);
      },
      async all() {
        return { results: normalize(await tx.$queryRawUnsafe(sql, ...values)) };
      },
      async run() {
        return {
          meta: { changes: await tx.$executeRawUnsafe(sql, ...values) },
        };
      },
    };
  };
  return {
    prepare,
    async batch(statements: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
  };
}
