const START_GRACE_MS = 5 * 60_000;
const TICK_GRACE_MS = 45 * 60_000;

export type RecoveryState = "stopped" | "starting" | "healthy" | "backlog" | "failed" | "overdue";
export type RecoveryHealthRow = {
  enabled: boolean;
  heartbeat_at: Date | string | null;
  last_success_at: Date | string | null;
  last_backlog: boolean | null;
  last_result: string | null;
  checked_at: Date | string;
};

export function sandboxRecoveryHealth(row: RecoveryHealthRow): RecoveryState {
  if (!row.enabled) return "stopped";
  const now = new Date(row.checked_at).getTime();
  const last = row.last_success_at ?? row.heartbeat_at;
  const time = last ? new Date(last).getTime() : NaN;
  const maxAge = row.last_success_at ? TICK_GRACE_MS : START_GRACE_MS;
  if (!Number.isFinite(now) || !Number.isFinite(time) || time > now || now - time > maxAge) return "overdue";
  if (row.last_result === "failed") return "failed";
  if (!row.last_success_at) return "starting";
  return row.last_backlog ? "backlog" : "healthy";
}
