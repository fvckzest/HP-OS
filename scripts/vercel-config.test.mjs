import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

function evaluate(settings) {
  return spawnSync(process.execPath, ["--input-type=module", "-e",
    'import { config } from "./vercel.ts"; console.log(JSON.stringify(config.crons));'],
  { env: { VERCEL_ENV: "production", ...settings }, encoding: "utf8" });
}

test("the public website has no scheduled jobs at either configuration entry point", () => {
  assert.deepEqual(JSON.parse(readFileSync("web/vercel.json", "utf8")).crons, []);
  assert.deepEqual(JSON.parse(evaluate({}).stdout), []);
});

test("API recovery requires both settings and runs every minute", () => {
  const database = { HPOS_DATABASE_URL: "test" };
  const secret = { CRON_SECRET: "test" };
  for (const partial of [database, secret]) {
    const result = evaluate(partial);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Configure both HPOS_DATABASE_URL and CRON_SECRET/);
  }
  assert.deepEqual(JSON.parse(evaluate({ ...database, ...secret }).stdout), [
    { path: "/api/cron/process", schedule: "* * * * *" },
  ]);
});
