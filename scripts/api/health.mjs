// Aggregate diagnostics for the local operator. Do not expose queue counts on a Site route.
import pg from "pg";
const local = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if ((process.env.HPOS_DATABASE_URL ?? local) !== local) throw new Error("Health checks require the default local database.");
const client = new pg.Client({ connectionString: local, connectionTimeoutMillis: 2000, statement_timeout: 3000 });
const start = performance.now();
try {
  await client.connect();
  await client.query("begin read only");
  const { rows } = await client.query(`
    select clock_timestamp() as checked_at, count(*)::integer as pending_jobs,
      count(*) filter (where j.requires_verification)::integer as verification_jobs,
      count(*) filter (where c.lease_expires_at <= now())::integer as expired_job_leases,
      (select count(*)::integer from hpos.orders where payment_status = 'paid'
        and issuance_status in ('pending', 'failed')) as pending_paid_orders,
      (select count(*)::integer from hpos.payment_attempts where status = 'requires_verification') as payment_checks
    from hpos.notification_jobs j
    left join hpos.notification_claims c on c.site_id = j.site_id and c.id = j.claim_id
    where j.status = 'pending' and not j.is_superseded`);
  await client.query("commit");
  console.log(JSON.stringify({ database: "available", ...rows[0], elapsed_ms: Math.round(performance.now() - start) }));
} catch {
  console.error("Local health check failed. Check PostgreSQL, migrations and the query timeout.");
  process.exitCode = 1;
} finally {
  await client.end();
}
