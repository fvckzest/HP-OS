import { randomUUID } from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import type { IdempotentResult } from "./api-idempotency";
import type { NotificationJobRow, NotificationKind } from "./notification-contract";
import { CLAIMED_JOB_SELECT, jobObject } from "./notification-projection";

interface Actor { type: "user" | "system"; reference: string }
interface Candidate { id: string; event_id: string | null; access_request_id: string | null }
interface SelectedJob { id: string; verificationOnly: boolean }

async function lockApproval(client: PoolClient, siteId: string, candidate: Candidate): Promise<SelectedJob | null> {
  // Decision actions use the same advisory lock before locking Event,
  // request, and job rows. This prevents a withdrawal from racing a
  // worker claim while keeping lock order deterministic.
  await client.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`access-request:${siteId}:${candidate.access_request_id}`]);
  if (candidate.event_id) {
    await client.query(
      `select e.id from hpos.events e join hpos.ticket_offerings o on o.id = e.ticket_offering_id and o.event_id = e.id and o.site_id = e.site_id
       where e.site_id = $1 and e.id = $2 for update of e, o`,
      [siteId, candidate.event_id],
    );
  }
  const requestCurrent = await client.query<{ status: string; event_id: string; token_hash: string | null; event_active: boolean }>(
    `select request_row.status, request_row.event_id, token.token_hash,
            (event_row.publication_status = 'published' and event_row.visibility = 'private'
             and event_row.is_canceled = false and event_row.is_archived = false) as event_active
     from hpos.access_requests request_row
     left join hpos.access_request_approval_tokens token
       on token.site_id = request_row.site_id and token.access_request_id = request_row.id and token.revoked_at is null
     join hpos.events event_row on event_row.site_id = request_row.site_id and event_row.id = request_row.event_id
     where request_row.site_id = $1 and request_row.id = $2
     for update of request_row`,
    [siteId, candidate.access_request_id],
  );
  const job = await client.query<{ id: string; claim_id: string | null; attempt_count: number; requires_verification: boolean; access_request_token_hash: string | null }>(
    `select j.id, j.claim_id, j.attempt_count, j.requires_verification, j.access_request_token_hash
     from hpos.notification_jobs j
     left join hpos.notification_claims c on c.id = j.claim_id and c.site_id = j.site_id
     where j.site_id = $1 and j.id = $2 and j.status = 'pending' and j.is_superseded = false
       and j.available_at <= clock_timestamp()
       and (j.claim_id is null or c.closed_at is not null or c.lease_expires_at <= clock_timestamp())
     for update of j skip locked`,
    [siteId, candidate.id],
  );
  const current = requestCurrent.rows[0];
  const lockedJob = job.rows[0];
  if (!lockedJob) return null;
  const tokenMatches = Boolean(current && current.status === "approved" && current.event_active && current.event_id === candidate.event_id && current.token_hash && lockedJob.access_request_token_hash === current.token_hash);
  if (!tokenMatches) {
    // A job with no dispatch attempt is safe to discard. If a provider
    // outcome may already be unknown, retain the row for a verification-
    // only claim. The response marks it superseded so a worker cannot
    // resend the old token, while the active claim still accepts a
    // completed, failed, or unknown reconciliation report.
    if (lockedJob.attempt_count === 0 && !lockedJob.requires_verification && !lockedJob.claim_id) {
      await client.query(`update hpos.notification_jobs set is_superseded = true, claim_id = null, updated_at = clock_timestamp() where site_id = $1 and id = $2`, [siteId, candidate.id]);
      return null;
    }
  }
  return { id: lockedJob.id, verificationOnly: !tokenMatches };
}

// The caller keeps all locks until the idempotent response is stored.
export async function claimJobs(client: PoolClient, siteId: string, limit: number, kinds: NotificationKind[] | null, actor: Actor): Promise<IdempotentResult> {
  const candidates = await client.query<Candidate>(
    `select j.id, j.event_id, j.access_request_id
     from hpos.notification_jobs j
     left join hpos.notification_claims c on c.id = j.claim_id and c.site_id = j.site_id
     where j.site_id = $1 and j.status = 'pending' and j.is_superseded = false
       and j.available_at <= clock_timestamp()
       and (j.claim_id is null or c.closed_at is not null or c.lease_expires_at <= clock_timestamp())
       and ($2::text[] is null or j.kind = any($2::text[]))
     order by j.available_at, j.created_at, j.id
     limit $3`,
    [siteId, kinds, limit * 2],
  );

  const picked: SelectedJob[] = [];
  let index = 0;
  while (index < candidates.rows.length && picked.length < limit) {
    const candidate = candidates.rows[index];
    if (candidate.access_request_id) {
      const approval = await lockApproval(client, siteId, candidate);
      if (approval) picked.push(approval);
      index++;
      continue;
    }

    // Batch adjacent jobs only. Keep the queue order and the separate approval lock order.
    const ids: string[] = [];
    while (index < candidates.rows.length && !candidates.rows[index].access_request_id) {
      ids.push(candidates.rows[index++].id);
    }
    const locked = await client.query<{ id: string }>(
      `select j.id from hpos.notification_jobs j
       left join hpos.notification_claims c on c.id = j.claim_id and c.site_id = j.site_id
       where j.site_id = $1 and j.id = any($2::uuid[]) and j.access_request_id is null
         and j.status = 'pending' and not j.is_superseded and j.available_at <= clock_timestamp()
         and (j.claim_id is null or c.closed_at is not null or c.lease_expires_at <= clock_timestamp())
       order by j.available_at, j.created_at, j.id
       limit $3 for update of j skip locked`,
      [siteId, ids, limit - picked.length],
    );
    for (const row of locked.rows) picked.push({ id: row.id, verificationOnly: false });
  }
  if (picked.length === 0) return { status: 200, data: { claim_id: null, lease_expires_at: null, jobs: [] } };

  const claimId = randomUUID();
  const verificationOnly = new Set(picked.filter(row => row.verificationOnly).map(row => row.id));
  // PostgreSQL already checked eligibility under lock. Any prior claim needs verification.
  const claim = await client.query<{ lease_expires_at: Date }>(
    `with lease as (
       insert into hpos.notification_claims (id, site_id, lease_expires_at, created_actor_type, created_actor_reference)
       values ($1, $2, clock_timestamp() + interval '5 minutes', $3, $4)
       returning id, site_id, lease_expires_at
     )
     update hpos.notification_jobs j
     set claim_id = lease.id, lease_fence = j.lease_fence + 1,
         requires_verification = j.requires_verification or j.claim_id is not null or j.id = any($6::uuid[]),
         updated_at = clock_timestamp()
     from lease
     where j.site_id = lease.site_id and j.id = any($5::uuid[]) and j.status = 'pending' and not j.is_superseded
     returning lease.lease_expires_at`,
    [claimId, siteId, actor.type, actor.reference, picked.map(row => row.id), [...verificationOnly]],
  );
  const jobs = await client.query<NotificationJobRow & QueryResultRow>(`${CLAIMED_JOB_SELECT} where j.site_id = $1 and j.claim_id = $2 order by j.available_at, j.created_at, j.id`, [siteId, claimId]);
  if (jobs.rows.length !== picked.length) throw new Error("Incomplete notification claim.");
  return { status: 200, data: { claim_id: claimId, lease_expires_at: claim.rows[0].lease_expires_at, jobs: jobs.rows.map((row) => jobObject(row, verificationOnly.has(row.id))) } };
}
