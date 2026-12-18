import type { QueryResultRow } from "pg";
import type { NotificationJobRow } from "./notification-contract";

// Reads check approval validity in the same snapshot as the payload.
// Claims already checked it while holding the request and Event locks.
const approvalStatus = `(j.is_superseded or (j.kind = 'access_approved' and not exists (
       select 1
       from hpos.access_requests request_row
       join hpos.access_request_approval_tokens token
         on token.access_request_id = request_row.id and token.site_id = request_row.site_id
       join hpos.events event_row
         on event_row.id = request_row.event_id and event_row.site_id = request_row.site_id
       where request_row.site_id = j.site_id and request_row.id = j.access_request_id and request_row.event_id = j.event_id
         and request_row.status = 'approved'
         and token.token_hash = j.access_request_token_hash and token.revoked_at is null
         and event_row.publication_status = 'published'
         and event_row.visibility = 'private'
         and event_row.is_canceled = false and event_row.is_archived = false
       )))`;
export const JOB_SELECT = selectJobs(approvalStatus);
export const CLAIMED_JOB_SELECT = selectJobs("j.is_superseded");

function selectJobs(superseded: string): string {
  return `select j.id, j.site_id, j.kind, j.status, j.event_id, j.order_id, j.access_request_id, j.access_request_token_hash, j.ticket_id,
       ${superseded} as is_superseded,
       j.attempt_count, j.available_at, j.created_at,
       to_char(j.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_cursor_time,
       j.updated_at,
       j.requires_verification, j.provider_message_reference, j.failure_class, j.payload, j.claim_id, j.lease_fence,
       c.lease_expires_at,
       (select coalesce(jsonb_agg(jsonb_build_object(
          'claim_id', recent.claim_id, 'lease_fence', recent.lease_fence,
          'attempt_number', recent.attempt_number, 'outcome', recent.outcome,
          'provider_message_reference', recent.provider_message_reference,
          'observed_at', recent.observed_at, 'error_code', recent.error_code,
          'failure_class', recent.failure_class
        ) order by recent.attempt_number desc, recent.id desc), '[]'::jsonb)
        from (select a.id, a.claim_id, a.lease_fence, a.attempt_number, a.outcome, a.provider_message_reference, a.observed_at, a.error_code, a.failure_class
              from hpos.notification_dispatch_attempts a where a.site_id = j.site_id and a.job_id = j.id
              order by a.attempt_number desc, a.id desc limit 50) recent) as dispatch_attempts,
       (select coalesce(jsonb_agg(jsonb_build_object(
          'provider_message_reference', recent.provider_message_reference,
          'provider_event_reference', recent.provider_event_reference,
          'outcome', recent.outcome, 'observed_at', recent.observed_at
        ) order by recent.observed_at desc, recent.id desc), '[]'::jsonb)
        from (select d.id, d.provider_message_reference, d.provider_event_reference, d.outcome, d.observed_at
              from hpos.notification_delivery_events d where d.site_id = j.site_id and d.job_id = j.id
              order by d.observed_at desc, d.id desc limit 50) recent) as delivery_reports,
       (select d.outcome from hpos.notification_delivery_events d
        where d.site_id = j.site_id and d.job_id = j.id
        order by d.observed_at desc, d.id desc limit 1) as delivery_status
     from hpos.notification_jobs j
     left join hpos.notification_claims c on c.id = j.claim_id and c.site_id = j.site_id`;
}

export function jobObject(row: NotificationJobRow & QueryResultRow, forceSuperseded = false): Record<string, unknown> {
  return {
    job_id: row.id,
    kind: row.kind,
    status: row.status,
    event_id: row.event_id,
    order_id: row.order_id,
    access_request_id: row.access_request_id,
    ticket_id: row.ticket_id,
    is_superseded: row.is_superseded || forceSuperseded,
    attempt_count: row.attempt_count,
    available_at: row.available_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    requires_verification: row.requires_verification,
    provider_message_reference: row.provider_message_reference,
    failure_class: row.failure_class,
    payload: row.payload,
    claim_id: row.claim_id,
    lease_expires_at: row.lease_expires_at,
    lease_fence: Number(row.lease_fence),
    dispatch_attempts: (row as NotificationJobRow & { dispatch_attempts?: unknown[] }).dispatch_attempts ?? [],
    delivery_status: (row as NotificationJobRow & { delivery_status?: string | null }).delivery_status ?? null,
    delivery_reports: (row as NotificationJobRow & { delivery_reports?: unknown[] }).delivery_reports ?? [],
  };
}
