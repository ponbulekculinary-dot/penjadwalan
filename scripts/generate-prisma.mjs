// Prisma's official WASM parser + standard generator JSON-RPC protocol.
// engineType=client uses the PostgreSQL driver adapter, no Rust binary needed.
import internals from "@prisma/internals";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
const require = createRequire(import.meta.url),
  schemaPath = resolve("prisma/schema.prisma"),
  datamodel = readFileSync(schemaPath, "utf8");
const config = await internals.getConfig({
  datamodel,
  ignoreEnvVarErrors: true,
});
const dmmf = await internals.getDMMF({ datamodel });
const generator = {
  ...config.generators[0],
  output: { value: resolve("node_modules/.prisma/client"), fromEnvVar: null },
  sourceFilePath: schemaPath,
};
const options = {
  generator,
  otherGenerators: [],
  schemaPath,
  datamodel,
  dmmf,
  datasources: config.datasources.map((d) => ({
    ...d,
    activeProvider: d.provider,
  })),
  binaryPaths: {},
  version: "6.19.3",
  envPaths: { rootEnvPath: null, schemaEnvPath: null },
  noEngine: false,
};
const child = spawn(
  process.execPath,
  [
    "-e",
    "process.argv[1]=require.resolve('@prisma/client/generator-build/index.js');require(process.argv[1]);",
  ],
  { stdio: ["pipe", "pipe", "pipe"] },
);
let output = "";
child.stderr.on("data", (b) => {
  output += b;
  if (
    output.split("\n").some((l) => {
      try {
        return JSON.parse(l).id === 1;
      } catch {
        return false;
      }
    })
  )
    child.stdin.end();
});
child.stdout.on("data", (b) => process.stdout.write(b));
const done = new Promise((yes, no) => {
  child.on("error", no);
  child.on("close", (code) => {
    try {
      const reply = output
        .split("\n")
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .find((x) => x?.id === 1);
      if (code || reply?.error || !reply)
        throw Error(
          reply?.error?.message || output || "Prisma generator failed",
        );
      yes();
    } catch (e) {
      no(e);
    }
  });
});
child.stdin.on("error", () => {});
child.stdin.write(
  JSON.stringify({
    jsonrpc: "2.0",
    method: "generate",
    params: options,
    id: 1,
  }) + "\n",
);
await done;
console.log("Prisma client generated (WASM/client engine).");
