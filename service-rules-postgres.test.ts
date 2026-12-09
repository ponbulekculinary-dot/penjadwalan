import { test } from "node:test";
import { dispatch } from "./src/server/api";
import { prisma } from "./src/lib/db";
import { postgresDB } from "./src/server/postgres";
import { serviceRulesScenario } from "./service-rules.test.mjs";
if (
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL || "").hostname,
  )
)
  throw Error("Local database required");
test("PostgreSQL and Zod accept multi-date requests and enforce the same rules as SQLite", async () => {
  try {
    await serviceRulesScenario(
      (member: string, data: unknown) =>
        dispatch(
          new Request("http://localhost:3091/api/service-rules", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }),
          member,
        ),
      postgresDB(prisma),
    );
  } finally {
    await prisma.$disconnect();
  }
});
