import assert from "node:assert/strict";
import { mock } from "node:test";
import pg from "pg";
import { claimJobs } from "../src/server/notification-claims.ts";

const local = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if ((process.env.HPOS_DATABASE_URL ?? local) !== local) {
  throw new Error("The claim benchmark requires the dedicated local database.");
}
const client = new pg.Client({ connectionString: local, connectionTimeoutMillis: 3000 });
await client.connect();
try {
  await client.query("begin");
  const site = await client.query(`
    with org as (insert into hpos.organizations (name) values ('Claim benchmark') returning id)
    insert into hpos.sites (organization_id, name) select id, 'Synthetic worker' from org returning id`);
  const siteId = site.rows[0].id;
  for (const size of [1, 10, 50, 100]) {
    const times = [];
    const counts = new Set();
    for (let run = 0; run <= 10; run++) {
      await client.query("savepoint sample");
      await client.query(`
        insert into hpos.notification_jobs (site_id, kind, ticket_id, payload)
        select $1, 'wallet_update', gen_random_uuid(), '{}'::jsonb from generate_series(1, $2::int)`, [siteId, size]);
      let calls = 0;
      const measured = { query(...args) { calls++; return client.query(...args); } };
      const start = performance.now();
      const { data } = await claimJobs(measured, siteId, size, null, { type: "system", reference: "benchmark" });
      const elapsed = performance.now() - start;
      assert.equal(new Set(data.jobs.map(job => job.job_id)).size, size);
      assert(data.jobs.every(job => job.claim_id === data.claim_id && job.lease_fence === 1 && !job.requires_verification));
      if (run > 0) times.push(elapsed);
      counts.add(calls);
      await client.query("rollback to sample");
      await client.query("release sample");
    }
    times.sort((a, b) => a - b);
    console.log({ size, queries: [...counts], median_ms: Number(((times[4] + times[5]) / 2).toFixed(2)) });
    assert(Math.max(...counts) <= 4, "An ordinary claim exceeded four database calls.");
  }

  // Simulate an application clock behind the database at the lease boundary.
  await client.query(`
    with expired as (
      insert into hpos.notification_claims (id, site_id, lease_expires_at, created_actor_type, created_actor_reference)
      values (gen_random_uuid(), $1, clock_timestamp() - interval '1 second', 'system', 'benchmark') returning id
    )
    insert into hpos.notification_jobs (site_id, kind, ticket_id, payload, claim_id, lease_fence)
    select $1, 'wallet_update', gen_random_uuid(), '{}'::jsonb, id, 1 from expired`, [siteId]);
  mock.timers.enable({ apis: ["Date"], now: Date.now() - 60_000 });
  try {
    const { data } = await claimJobs(client, siteId, 1, null, { type: "system", reference: "benchmark" });
    assert.equal(data.jobs[0]?.requires_verification, true, "Clock skew cleared the verification requirement.");
  } finally {
    mock.timers.reset();
  }
} finally {
  await client.query("rollback").finally(() => client.end());
}
