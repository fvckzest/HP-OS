// Run serially. Every suite starts a Next.js server in the same checkout.
import { spawnSync } from "node:child_process";
import { operations } from "../../src/server/v1-routes.ts";

const missing = new Set(Object.keys(operations));
for (const name of ["notifications", "private-access", "fee-reporting", "events", "group-wallet", "recovery", "historical-connections"]) {
  const result = spawnSync(process.execPath, [
    "--experimental-strip-types", "--import", "./scripts/api/check-http.mjs", "scripts/verify-" + name + ".mjs",
  ], { encoding: "utf8", env: { ...process.env, HPOS_VERIFY_SDK: "1" }, maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) {
    for (const line of result.stderr.split("\n")) if (line.startsWith("Contract mismatch:")) console.error(line);
    throw new Error("Failed " + name + ". Run the individual local suite for details.");
  }
  const ids = result.stdout.match(/^Contract coverage: (.*)$/m)?.[1].split(" ") ?? [];
  for (const id of ids) missing.delete(id);
  console.log(name, ids.length, "operations checked");
}
if (missing.size) throw new Error("Missing successful HTTP coverage for " + [...missing].join(", "));
console.log("Verified all " + Object.keys(operations).length + " operations against local HTTP responses.");
