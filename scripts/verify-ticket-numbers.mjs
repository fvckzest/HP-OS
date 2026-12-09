import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

const localUrl = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const databaseUrl = process.env.HPOS_DATABASE_URL ?? localUrl;
assert.equal(databaseUrl, localUrl, "Ticket number verification requires the dedicated local database.");
const pool = new pg.Pool({ connectionString: databaseUrl, max: 16, connectionTimeoutMillis: 2000 });
const suffix = randomUUID().replaceAll("-", "");
const schemas = [`number_empty_${suffix}`, `number_history_${suffix}`];
const migration = await readFile(new URL("../supabase/migrations/20261209234958_global_ticket_number.sql", import.meta.url), "utf8");

async function createFixture(schema, history) {
  await pool.query(`create schema ${schema}`);
  await pool.query(`create table ${schema}.tickets (id uuid primary key, site_id uuid not null, issued_at timestamptz not null, created_at timestamptz not null)`);
  for (const ticket of history) {
    await pool.query(`insert into ${schema}.tickets values ($1, $2, $3, $4)`, ticket);
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(migration.replaceAll("hpos.", `${schema}.`));
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

try {
  const siteA = randomUUID();
  const siteB = randomUUID();
  const older = "00000000-0000-0000-0000-000000000001";
  const tiedFirst = "00000000-0000-0000-0000-000000000002";
  const tiedSecond = "00000000-0000-0000-0000-000000000003";
  const laterCreated = "00000000-0000-0000-0000-000000000000";
  await createFixture(schemas[0], []);
  await createFixture(schemas[1], [
    [tiedSecond, siteB, "2025-01-02Z", "2025-01-02Z"],
    [older, siteB, "2025-01-01Z", "2025-01-03Z"],
    [tiedFirst, siteA, "2025-01-02Z", "2025-01-02Z"],
    [laterCreated, siteA, "2025-01-02Z", "2025-01-03Z"],
  ]);
  const history = await pool.query(`select id, ticket_number::text from ${schemas[1]}.tickets order by ticket_number`);
  assert.deepEqual(history.rows.map((row) => [row.id, row.ticket_number]), [[older, "1"], [tiedFirst, "2"], [tiedSecond, "3"], [laterCreated, "4"]]);
  for (const [schema, expected] of [[schemas[0], "1"], [schemas[1], "5"]]) {
    const inserted = await pool.query(`insert into ${schema}.tickets (id, site_id, issued_at, created_at) values ($1, $2, now(), now()) returning ticket_number::text`, [randomUUID(), siteA]);
    assert.equal(inserted.rows[0].ticket_number, expected);
  }
  const schema = schemas[1];
  const concurrent = await Promise.all(Array.from({ length: 32 }, (_, i) => pool.query(
    `insert into ${schema}.tickets (id, site_id, issued_at, created_at) values ($1, $2, now(), now()) returning ticket_number::text`,
    [randomUUID(), i % 2 ? siteA : siteB],
  )));
  assert.equal(new Set(concurrent.map((result) => result.rows[0].ticket_number)).size, 32);
  await assert.rejects(pool.query(`update ${schema}.tickets set ticket_number = 9999 where id = $1`, [older]), { code: "428C9" });
  await assert.rejects(pool.query(`update ${schema}.tickets set ticket_number = default where id = $1`, [older]), /cannot be changed/);
  await assert.rejects(pool.query(`insert into ${schema}.tickets (id, site_id, issued_at, created_at, ticket_number) values ($1, $2, now(), now(), 1)`, [randomUUID(), siteA]), { code: "428C9" });
  const client = await pool.connect();
  let rolledBack;
  try {
    await client.query("begin");
    rolledBack = (await client.query(`insert into ${schema}.tickets (id, site_id, issued_at, created_at) values ($1, $2, now(), now()) returning ticket_number::text`, [randomUUID(), siteA])).rows[0].ticket_number;
    await client.query("rollback");
  } finally {
    client.release();
  }
  const afterRollback = await pool.query(`insert into ${schema}.tickets (id, site_id, issued_at, created_at) values ($1, $2, now(), now()) returning ticket_number::text`, [randomUUID(), siteA]);
  assert(BigInt(afterRollback.rows[0].ticket_number) > BigInt(rolledBack), "A rolled-back number was reused.");
  await pool.query(`delete from ${schema}.tickets where id = $1`, [older]);
  const afterDelete = await pool.query(`insert into ${schema}.tickets (id, site_id, issued_at, created_at) values ($1, $2, now(), now()) returning ticket_number::text`, [randomUUID(), siteB]);
  assert(BigInt(afterDelete.rows[0].ticket_number) > BigInt(afterRollback.rows[0].ticket_number), "A deleted number was reused.");
  console.log("Ticket number migration verified: empty and historical backfills, timestamp ties, next value, concurrent Sites, immutability, rollback gaps and no reuse.");
} finally {
  for (const schema of schemas) await pool.query(`drop schema if exists ${schema} cascade`);
  await pool.end();
}
