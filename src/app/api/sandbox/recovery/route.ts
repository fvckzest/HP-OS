import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { start } from "workflow/api";
import { getBusinessPool } from "@/server/database";
import { sandboxRecoveryAllowed } from "@/server/sandbox-recovery-config";
import { sandboxRecoveryHealth, type RecoveryHealthRow } from "@/server/sandbox-recovery-health";
import { sandboxRecovery } from "@/workflows/sandbox-recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const expected = process.env.HPOS_SANDBOX_RECOVERY_SECRET;
  if (!sandboxRecoveryAllowed() || !expected || expected.length < 32) return false;
  const supplied = request.headers.get("authorization") ?? "";
  return timingSafeEqual(createHash("sha256").update(supplied).digest(), createHash("sha256").update(`Bearer ${expected}`).digest());
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 });
  try {
    const result = await getBusinessPool().query<RecoveryHealthRow>("select enabled,run_id,heartbeat_at,last_success_at,last_backlog,last_result,clock_timestamp() as checked_at from hpos.sandbox_recovery_control where singleton=true");
    const row = result.rows[0];
    if (!row) throw new Error("Sandbox recovery control unavailable");
    return Response.json({ ...row, status: sandboxRecoveryHealth(row) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 });
  const test = new URL(request.url).searchParams.get("test") === "1";
  let client;
  try {
    client = await getBusinessPool().connect();
    await client.query("begin");
    const state = await client.query<RecoveryHealthRow>("select enabled,heartbeat_at,last_success_at,last_backlog,last_result,clock_timestamp() as checked_at from hpos.sandbox_recovery_control where singleton=true for update");
    if (!state.rows[0]) throw new Error("Sandbox recovery control unavailable");
    if (!["stopped", "overdue"].includes(sandboxRecoveryHealth(state.rows[0]))) { await client.query("rollback"); return Response.json({ error: "already_running" }, { status: 409 }); }
    const generation = randomUUID();
    await client.query("update hpos.sandbox_recovery_control set generation=$1,enabled=true,heartbeat_at=clock_timestamp(),last_success_at=null,last_backlog=null,last_result='starting' where singleton=true", [generation]);
    const run = await start(sandboxRecovery, [generation, test]);
    await client.query("update hpos.sandbox_recovery_control set run_id=$1 where singleton=true", [run.runId]);
    await client.query("commit");
    return Response.json({ run_id: run.runId, test }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch {
    if (client) await client.query("rollback").catch(() => {});
    return Response.json({ error: "recovery_start_failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally { client?.release(); }
}

export async function DELETE(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 });
  try {
    await getBusinessPool().query("update hpos.sandbox_recovery_control set enabled=false where singleton=true");
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
