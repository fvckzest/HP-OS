import { getBusinessPool } from "./database";
import { sandboxRecoveryAllowed } from "./sandbox-recovery-config";
import { runBoundedProcessing } from "./notification-processing";
import { processPendingTicketIssuance } from "./ticket-issuance-service";
import { drainSandboxRecovery } from "./sandbox-recovery-batch";

export async function sandboxRecoveryTick(generation: string, sequence: number): Promise<"healthy" | "backlog" | "failed" | "stopped"> {
  "use step";
  if (!sandboxRecoveryAllowed()) return "stopped";
  let client;
  try {
    client = await getBusinessPool().connect();
    await client.query("begin");
    const current = await client.query<{ enabled: boolean; generation: string }>(
      "select enabled, generation from hpos.sandbox_recovery_control where singleton = true for update",
    );
    if (!current.rows[0]?.enabled || current.rows[0].generation !== generation) {
      await client.query("commit");
      return "stopped";
    }
    const backlog = await drainSandboxRecovery(() => runBoundedProcessing("vercel_workflow"), processPendingTicketIssuance);
    await client.query("update hpos.sandbox_recovery_control set heartbeat_at=clock_timestamp(), last_success_at=clock_timestamp(), last_backlog=$1, last_result=$2 where singleton=true", [backlog, `ok:${sequence}`]);
    await client.query("commit");
    return backlog ? "backlog" : "healthy";
  } catch {
    if (client) {
      await client.query("rollback").catch(() => {});
      await client.query("update hpos.sandbox_recovery_control set last_result='failed' where singleton=true and enabled=true and generation=$1", [generation]).catch(() => {});
    }
    console.error("Sandbox recovery tick failed. Existing reservations remain subject to normal safety rules.");
    return "failed";
  } finally { client?.release(); }
}

export async function stopSandboxRecovery(generation: string): Promise<void> {
  "use step";
  if (!sandboxRecoveryAllowed()) return;
  await getBusinessPool().query("update hpos.sandbox_recovery_control set enabled=false where singleton=true and generation=$1", [generation]);
}
