import test from "node:test";
import assert from "node:assert/strict";
import { sandboxRecoveryAllowed } from "../src/server/sandbox-recovery-config.ts";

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
