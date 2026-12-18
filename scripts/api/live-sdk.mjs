import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient, paginate, HposError } from "../../sdk/dist/index.js";

export async function verifyClient(baseUrl, apiKey, output) {
  const client = createClient({ baseUrl, apiKey });
  const spec = await fetch(baseUrl + "/openapi.json").then(response => response.json());
  assert.equal(spec.openapi, "3.1.0");
  const config = await client.getPaymentConfiguration();
  assert.equal(config.data.active_connection, null);
  const args = { idempotencyKey: randomUUID(), body: { actor: { type: "user", reference: "staff-test" }, title: "One" } };
  const draft = await client.createEvent(args);
  const replay = await client.createEvent(args);
  assert.equal(draft.data.event_id, replay.data.event_id);
  assert.notEqual(draft.request_id, replay.request_id);
  await client.createEvent({ ...args, idempotencyKey: randomUUID(), body: { ...args.body, title: "Two" } });
  const ids = new Set();
  for await (const item of paginate(cursor => client.listAdminEvents({ query: { limit: 1, cursor } }))) ids.add(item.event_id);
  assert.equal(ids.size, 2);
  await assert.rejects(client.listEvents({ query: { limit: 101 } }), error =>
    error instanceof HposError && error.status === 422 && error.details[0]?.field === "limit");
  const metrics = output().split("\n").filter(line => line.startsWith('{"event":"hpos.request"')).map(line => JSON.parse(line));
  const read = metrics.find(row => row.request_id === config.request_id);
  assert.equal(read?.status, 200);
  assert.equal(read.operation, "GET /v1/admin/payment-configuration");
  assert(read.duration_ms >= 0 && read.database_calls >= 3 && read.database_calls <= 4, "Configuration read exceeded its database budget.");
  assert(!output().includes(apiKey));
}
