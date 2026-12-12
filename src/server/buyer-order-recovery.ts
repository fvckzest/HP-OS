import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { apiFailure } from "./api-response";
import { withApiIdempotency } from "./api-idempotency";
import type { IdempotentResult } from "./api-idempotency";
import { enqueueNotificationJob } from "./notification-queue";
import type { AuthenticatedSite } from "./site-auth";
import { hasOnlyKeys, isObject as isObjectRecord, readJson } from "./http-request";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function noStore(response: Response): Response {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function tokenHash(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

async function parseRecoveryBody(request: Request): Promise<{ email: string; normalizedEmail: string } | Response> {
  const body = await readJson(request, {
    unsupportedMediaType: "Send the recovery email as application/json.",
    readError: "The recovery request body could not be read.",
    invalidJson: "The recovery request body must contain readable JSON.",
    nonObject: "The recovery request body must be a JSON object.",
  });
  if (body instanceof Response) return noStore(body);
  if (!isObjectRecord(body) || !hasOnlyKeys(body, ["email"]) || typeof body.email !== "string") {
    return noStore(apiFailure(422, "validation_failed", "Provide only the buyer email address for Order recovery."));
  }

  const email = body.email.trim();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return noStore(apiFailure(422, "validation_failed", "Provide a valid buyer email address.", {
      details: [{ field: "email", code: "invalid_email", message: "Use a valid email address of at most 254 characters." }],
    }));
  }
  return { email, normalizedEmail: email.toLowerCase() };
}

async function queueRecoveryEmail(
  client: PoolClient,
  site: AuthenticatedSite,
  normalizedEmail: string,
): Promise<IdempotentResult> {
  await client.query(
    "select pg_advisory_xact_lock(hashtextextended($1, 0))",
    [`order-recovery:${site.siteId}:${normalizedEmail}`],
  );

  const orders = await client.query<{
    id: string;
    order_reference: string;
    delivery_email: string;
  }>(
    `select id, order_reference, delivery_email
     from hpos.orders
     where site_id = $1 and lower(btrim(delivery_email)) = $2
     order by created_at asc, id asc
     for update`,
    [site.siteId, normalizedEmail],
  );
  if (orders.rowCount === 0) return { status: 202, data: { accepted: true } };

  const sends = await client.query<{ recent_hour_count: number; recent_minute_count: number }>(
    `select
       count(*) filter (where created_at >= clock_timestamp() - interval '1 hour')::integer as recent_hour_count,
       count(*) filter (where created_at >= clock_timestamp() - interval '1 minute')::integer as recent_minute_count
     from hpos.notification_jobs
     where site_id = $1 and kind = 'order_recovery'
       and created_at >= clock_timestamp() - interval '1 hour'
       and lower(btrim(payload ->> 'recipient_email')) = $2`,
    [site.siteId, normalizedEmail],
  );
  const recentHourCount = sends.rows[0]?.recent_hour_count ?? 0;
  const recentMinuteCount = sends.rows[0]?.recent_minute_count ?? 0;
  if (recentMinuteCount > 0 || recentHourCount >= 5) {
    return { status: 202, data: { accepted: true } };
  }

  const orderLinks = orders.rows.map((order) => ({
    order_id: order.id,
    order_reference: order.order_reference,
    order_token: randomBytes(32).toString("base64url"),
  }));
  // Insert all token digests in one statement with a common expiry.
  const expiry = await client.query<{ expires_at: Date }>(
    `with inserted as (
       insert into hpos.order_recovery_tokens (id, site_id, order_id, token_hash, expires_at)
       select gen_random_uuid(), $1, links.order_id, links.digest, statement_timestamp() + interval '30 minutes'
       from unnest($2::uuid[], $3::text[]) as links(order_id, digest)
       returning expires_at
     ) select expires_at from inserted limit 1`,
    [site.siteId, orderLinks.map(link => link.order_id), orderLinks.map(link => tokenHash(link.order_token))],
  );
  const expires_at = expiry.rows[0].expires_at.toISOString();

  await enqueueNotificationJob(client, {
    siteId: site.siteId,
    kind: "order_recovery",
    payload: { recipient_email: orders.rows[0].delivery_email, orders: orderLinks.map(link => ({ ...link, expires_at })) },
  });
  return { status: 202, data: { accepted: true } };
}

export async function handleBuyerOrderRecoveryPost(
  request: Request,
  site: AuthenticatedSite,
  path: string[],
): Promise<Response | null> {
  if (path.length !== 2 || path[0] !== "public" || path[1] !== "order-recovery") return null;

  const body = await parseRecoveryBody(request);
  if (body instanceof Response) return body;

  const response = await withApiIdempotency(
    request,
    site,
    { email: body.email },
    (client) => queueRecoveryEmail(client, site, body.normalizedEmail),
  );
  return noStore(response);
}
