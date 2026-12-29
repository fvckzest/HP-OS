type Processing = { has_more: boolean; recovered_jobs: number; verification_required_attempts: number; released_reservations: number };
type Issuance = { has_more: boolean; issued: number; blocked: number };

// Each operation is already bounded. Stop early when no work advances.
export async function drainSandboxRecovery(
  process: () => Promise<Processing>,
  issue: () => Promise<Issuance>,
  now: () => number = Date.now,
): Promise<boolean> {
  const started = now();
  let backlog = false;
  for (let batch = 0; batch < 5; batch++) {
    const processing = await process();
    const issuance = await issue();
    backlog = processing.has_more || issuance.has_more;
    const advanced = processing.recovered_jobs + processing.verification_required_attempts + processing.released_reservations + issuance.issued + issuance.blocked;
    if (!backlog || advanced === 0 || now() - started >= 10_000) break;
  }
  return backlog;
}
