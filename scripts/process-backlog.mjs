// Keep each HTTP request and database transaction bounded. Leave a pause
// between bursts even when other workers keep adding work.
export async function processBacklog(processBatch, now = () => performance.now()) {
  const deadline = now() + 10_000;
  for (let count = 0; count < 5; count++) {
    const result = await processBatch();
    if (!result.has_more || now() >= deadline) return;
    const progress = result.recovered_jobs || result.verification_required_attempts ||
      result.released_reservations || result.ticket_issuance?.issued || result.ticket_issuance?.blocked;
    if (!progress) return;
  }
}
