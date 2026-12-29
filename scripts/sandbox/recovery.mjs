import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";

// Fixed target: do not send the recovery secret to another deployment.
const deployment = "hp-os-api-git-codex-hosted-sandbox-hobby-lmnl.vercel.app";
const command = process.argv[2] ?? "status";
const check = process.argv[3] === "--check";
if (!["status", "start", "stop"].includes(command) || (process.argv.length > 3 && (!check || command !== "status")) || process.argv.length > 4) {
  console.error("Usage: pnpm sandbox:recovery [status [--check]|start|stop]");
  process.exit(1);
}

let secret = process.env.HPOS_SANDBOX_RECOVERY_SECRET;
try {
  if (!secret && process.env.HPOS_SANDBOX_ENV_FILE) {
    secret = parseEnv(await readFile(process.env.HPOS_SANDBOX_ENV_FILE, "utf8")).HPOS_SANDBOX_RECOVERY_SECRET;
  }
} catch {
  console.error("Cannot read the sandbox credentials file.");
  process.exit(1);
}
if (!secret || !/^[A-Za-z0-9_-]{32,}$/.test(secret)) {
  console.error("Set HPOS_SANDBOX_ENV_FILE to the sandbox credentials file, or set HPOS_SANDBOX_RECOVERY_SECRET.");
  process.exit(1);
}

const method = { status: "GET", start: "POST", stop: "DELETE" }[command];
const args = ["curl", "/api/sandbox/recovery", "--deployment", deployment, "--scope", "lmnl", "--", "--silent", "--show-error", "--config", "-", "--request", method, "--write-out", "\n%{http_code}"];
const result = await new Promise((resolve) => {
  const child = spawn("vercel", args, { stdio: ["pipe", "pipe", "ignore"] });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.on("error", () => resolve(null));
  child.on("close", (code) => resolve(code === 0 ? output : null));
  child.stdin.on("error", () => {});
  child.stdin.end(`header = "Authorization: Bearer ${secret}"\n`);
});
const match = result?.match(/\n(\d{3})$/);
if (!match) {
  console.error("Could not reach the protected preview. Check the Vercel CLI login, project link, and network.");
  process.exit(1);
}
const status = Number(match[1]);
const body = result.slice(0, match.index);
if (command === "start" && status === 409) {
  console.log("Recovery is already starting or has a recent successful tick.");
} else if (command === "start" && status === 202) {
  console.log("Recovery started. Check status again after a minute.");
} else if (command === "stop" && status === 204) {
  console.log("Recovery stopped. Sleeping workflow runs will exit at their next check.");
} else if (command === "status" && status === 200) {
  let data;
  try { data = JSON.parse(body); } catch { console.error("Invalid recovery status response."); process.exit(1); }
  const labels = {
    stopped: "STOPPED: recovery is disabled.",
    starting: "STARTING: waiting for the first successful tick.",
    healthy: "HEALTHY: a recovery tick succeeded recently.",
    backlog: "BACKLOG: recovery succeeded, but more work remains.",
    failed: "FAILED: the latest tick failed. The workflow will retry on its next cycle.",
    overdue: "OVERDUE: recovery has not succeeded within the expected time.",
  };
  if (!Object.hasOwn(labels, data.status)) { console.error("Unknown recovery status."); process.exit(1); }
  console.log(labels[data.status]);
  console.log(`Last successful tick: ${data.last_success_at ?? "none"}`);
  console.log(`Checked at: ${data.checked_at}`);
  console.log("Status is checked on demand; no automatic alert is configured.");
  if (check && !["healthy", "starting"].includes(data.status)) process.exitCode = 2;
} else {
  console.error(`Recovery ${command} failed (HTTP ${status}). Check access and the sandbox configuration.`);
  process.exitCode = 1;
}
