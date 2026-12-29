import test from "node:test";
import assert from "node:assert/strict";
import { sandboxRecoveryAllowed } from "../src/server/sandbox-recovery-config.ts";
import { sandboxRecoveryHealth } from "../src/server/sandbox-recovery-health.ts";
import { drainSandboxRecovery } from "../src/server/sandbox-recovery-batch.ts";

const url = "postgresql://hpos_sandbox_api.unbomhcyaggikciucbnf:test@aws-2-us-east-1.pooler.supabase.com:5432/hpos_hosted_sandbox?sslmode=verify-full&sslrootcert=supabase%2Fcerts%2Fsupabase-root-2021.crt";
const env = { NODE_ENV: "production", VERCEL_ENV: "preview", HPOS_SANDBOX_RECOVERY: "enabled", HPOS_DATABASE_URL: url };

test("recovery is limited to the isolated preview and verified database", () => {
  assert.equal(sandboxRecoveryAllowed(env), true);
  for (const change of [
    { NODE_ENV: "development" }, { VERCEL_ENV: "production" }, { HPOS_SANDBOX_RECOVERY: "disabled" },
    { HPOS_DATABASE_URL: url.replace("hpos_hosted_sandbox", "postgres") },
    { HPOS_DATABASE_URL: url.replace("hpos_sandbox_api.", "postgres.") },
    { HPOS_DATABASE_URL: url.replace("verify-full", "disable") },
    { HPOS_DATABASE_URL: url + "&extra=1" }, { HPOS_DATABASE_URL: "not-a-url" },
  ]) assert.equal(sandboxRecoveryAllowed({ ...env, ...change }), false);
});

test("sandbox recovery drains bounded batches and stops when no work advances", async () => {
  const issued = async () => ({ has_more: false, issued: 0, blocked: 0 });
  let calls = 0;
  const processing = async () => ({ has_more: ++calls < 3, recovered_jobs: 1, verification_required_attempts: 0, released_reservations: 0 });
  assert.equal(await drainSandboxRecovery(processing, issued), false);
  assert.equal(calls, 3);
  calls = 0;
  const busy = async () => ({ has_more: true, recovered_jobs: ++calls, verification_required_attempts: 0, released_reservations: 0 });
  assert.equal(await drainSandboxRecovery(busy, issued), true);
  assert.equal(calls, 5);
  calls = 0;
  const stalled = async () => { calls++; return { has_more: true, recovered_jobs: 0, verification_required_attempts: 0, released_reservations: 0 }; };
  assert.equal(await drainSandboxRecovery(stalled, issued), true);
  assert.equal(calls, 1);
  let elapsed = 0;
  calls = 0;
  assert.equal(await drainSandboxRecovery(busy, issued, () => { elapsed += 6000; return elapsed; }), true);
  assert.equal(calls, 2);
});

test("health reports stopped, starting, recent success, backlog and overdue", () => {
  const checked_at = "2026-12-29T12:00:00Z";
  const row = { enabled: true, checked_at, heartbeat_at: "2026-12-29T11:59:00Z", last_success_at: null, last_backlog: null, last_result: "starting" };
  assert.equal(sandboxRecoveryHealth({ ...row, enabled: false }), "stopped");
  assert.equal(sandboxRecoveryHealth(row), "starting");
  assert.equal(sandboxRecoveryHealth({ ...row, heartbeat_at: "2026-12-29T11:54:00Z" }), "overdue");
  const successful = { ...row, last_success_at: "2026-12-29T11:44:00Z" };
  assert.equal(sandboxRecoveryHealth(successful), "healthy");
  assert.equal(sandboxRecoveryHealth({ ...successful, last_backlog: true }), "backlog");
  assert.equal(sandboxRecoveryHealth({ ...successful, last_result: "failed" }), "failed");
  assert.equal(sandboxRecoveryHealth({ ...successful, last_success_at: "2026-12-29T11:14:00Z" }), "overdue");
  assert.equal(sandboxRecoveryHealth({ ...successful, last_success_at: "bad" }), "overdue");
  assert.equal(sandboxRecoveryHealth({ ...successful, last_success_at: "2026-12-29T12:01:00Z" }), "overdue");
});
