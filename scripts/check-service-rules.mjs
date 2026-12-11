import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, pbkdf2Sync } from "node:crypto";
import { spawn } from "node:child_process";
const qaPort = Number(process.env.FRAME_QA_PORT || 3091);
const qaPgPort = Number(process.env.FRAME_QA_PG_PORT || 55435);
const password = randomBytes(24).toString("hex");
const cluster = new EmbeddedPostgres({
  databaseDir: mkdtempSync(join(tmpdir(), "kamera-services-")),
  user: "frame",
  password,
  port: qaPgPort,
  persistent: false,
  autoRehydrateSymlinks: true,
  onLog: () => {},
  onError: () => {},
});
let server;
const run = (args, env) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(Error("Integration check failed: " + code)),
    );
  });
try {
  await cluster.initialise();
  await cluster.start();
  await cluster.createDatabase("frame");
  const connection = `postgresql://frame:${password}@localhost:${qaPgPort}/frame`;
  const env = {
    ...process.env,
    DATABASE_URL: connection,
    DIRECT_URL: connection,
    AUTH_SECRET: randomBytes(32).toString("base64"),
    AUTH_URL: `http://localhost:${qaPort}`,
    AUTH_TRUST_HOST: "true",
    FRAME_SERVICE_RULES_POSTGRES: "yes",
    FRAME_LOCAL_PREVIEW: "yes",
  };
  const db = cluster.getPgClient("frame");
  await db.connect();
  for (const dir of readdirSync("prisma/migrations")
    .filter((x) => /^\d/.test(x))
    .sort())
    await db.query(
      readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8"),
    );
  const salt = randomBytes(16);
  const hash =
    salt.toString("hex") +
    ":" +
    pbkdf2Sync("LocalServiceRules!2026", salt, 310000, 32, "sha256").toString(
      "hex",
    );
  await db.query(
    "UPDATE users SET password_hash=$1,must_change_password=false",
    [hash],
  );
  await db.end();
  if (!process.argv.includes("--demo-preview")) {
    await run(
      [
        "node_modules/tsx/dist/cli.mjs",
        "--test",
        "service-rules-postgres.test.ts",
      ],
      env,
    );
  }
  if (
    process.argv.includes("--preview") ||
    process.argv.includes("--demo-preview")
  ) {
    server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-p",
        String(qaPort),
        "--hostname",
        "127.0.0.1",
      ],
      { env, stdio: "inherit" },
    );
    console.log(
      `ISOLATED QA PREVIEW: http://localhost:${qaPort} | fixture accounts EMEN/EVAN/YUSIFA | fixture password LocalServiceRules!2026 | no production records`,
    );
    await new Promise((resolve) => {
      for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, resolve);
      server.once("exit", resolve);
    });
  }
} finally {
  if (server) server.kill("SIGTERM");
  await cluster.stop();
}
