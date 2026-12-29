import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("sandbox operator sends the secret through stdin and reports status", () => {
  const dir = mkdtempSync(join(tmpdir(), "hpos-recovery-cli-"));
  const secret = "sandbox_test_secret_abcdefghijklmnopqrstuvwxyz";
  try {
    writeFileSync(join(dir, "vercel"), `#!/usr/bin/env node
let input = "";
process.stdin.on("data", chunk => input += chunk);
process.stdin.on("end", () => {
  const args = process.argv.slice(2);
  if (args.join(" ").includes(process.env.HPOS_SANDBOX_RECOVERY_SECRET) || !input.includes(process.env.HPOS_SANDBOX_RECOVERY_SECRET) || !args.includes("hp-os-api-git-codex-hosted-sandbox-hobby-lmnl.vercel.app")) process.exit(3);
  process.stdout.write(process.env.TEST_RESPONSE);
});
`, { mode: 0o755 });
    for (const [state, exit] of [["healthy", 0], ["overdue", 2], ["failed", 2], ["stopped", 2]]) {
      const response = JSON.stringify({ status: state, last_success_at: null, checked_at: "2026-12-29T12:00:00Z" }) + "\n200";
      const run = spawnSync(process.execPath, ["scripts/sandbox/recovery.mjs", "status", "--check"], {
        encoding: "utf8", env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, HPOS_SANDBOX_RECOVERY_SECRET: secret, TEST_RESPONSE: response },
      });
      assert.equal(run.status, exit, run.stderr);
      assert.match(run.stdout, new RegExp(state.toUpperCase()));
      assert.ok(!run.stdout.includes(secret) && !run.stderr.includes(secret));
    }
    const stopped = JSON.stringify({ status: "stopped", last_success_at: null, checked_at: "2026-12-29T12:00:00Z" }) + "\n200";
    const view = spawnSync(process.execPath, ["scripts/sandbox/recovery.mjs", "status"], {
      encoding: "utf8", env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, HPOS_SANDBOX_RECOVERY_SECRET: secret, TEST_RESPONSE: stopped },
    });
    assert.equal(view.status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
