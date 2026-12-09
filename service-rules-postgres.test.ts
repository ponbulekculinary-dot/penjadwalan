import { test } from "node:test";
import { dispatch } from "./src/server/api";
import { prisma } from "./src/lib/db";
import { postgresDB } from "./src/server/postgres";
import { assignmentPlanScenario } from "./assignment-plan.test.mjs";
import { scheduleEditorsScenario } from "./schedule-editors.test.mjs";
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
    await scheduleEditorsScenario(
      async (member: string, path: string, data: unknown) => {
        const response = await dispatch(
          new Request("http://localhost:3091/api/" + path, {
            method: data === undefined ? "GET" : "POST",
            headers: { "Content-Type": "application/json" },
            body: data === undefined ? undefined : JSON.stringify(data),
          }),
          member,
        );
        return { status: response.status, body: await response.json() };
      },
    );
    await assignmentPlanScenario(
      async (member: string, path: string, data: unknown) => {
        const response = await dispatch(
          new Request("http://localhost:3091/api/" + path, {
            method: data === undefined ? "GET" : "POST",
            headers: { "Content-Type": "application/json" },
            body: data === undefined ? undefined : JSON.stringify(data),
          }),
          member,
        );
        return { status: response.status, body: await response.json() };
      },
      postgresDB(prisma),
    );
  } finally {
    await prisma.$disconnect();
  }
});
