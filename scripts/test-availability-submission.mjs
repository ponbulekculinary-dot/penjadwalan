import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
const password = randomBytes(24).toString("hex");
const pg = new EmbeddedPostgres({
  databaseDir: mkdtempSync(join(tmpdir(), "frame-availability-")),
  user: "frame",
  password,
  port: 55436,
  persistent: false,
});
try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("frame");
  const client = pg.getPgClient("frame");
  await client.connect();
  try {
    for (const dir of readdirSync("prisma/migrations")
      .filter((x) => /^\d/.test(x))
      .sort())
      await client.query(
        readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8"),
      );
  } finally {
    await client.end();
  }
  const code = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", "--test", "--test-concurrency=1", "availability-submission-postgres.test.ts", "schedule-final-postgres.test.ts"],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL: `postgresql://frame:${password}@127.0.0.1:55436/frame`,
        },
      },
    );
    child.on("error", reject);
    child.on("exit", resolve);
  });
  if (code !== 0) process.exitCode = 1;
} finally {
  await pg.stop();
}
