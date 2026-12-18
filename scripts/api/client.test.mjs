import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { createClient, HposError, paginate } from "../../sdk/dist/index.js";
import { operations, matchRoute } from "../../src/server/v1-routes.ts";
import { operationForV1 } from "../../src/server/api-diagnostics.ts";
import { listLimit } from "../../src/server/pagination.ts";

const settings = { apiKey: "synthetic", baseUrl: "https://api.example.test" };
const eventId = randomUUID();
const spec = JSON.parse(readFileSync(new URL("../../public/openapi.json", import.meta.url)));
function response(value, status = 200, headers = {}) {
  const request_id = randomUUID();
  return Response.json({ ...value, request_id }, { status, headers: { ...headers, "X-Request-Id": request_id } });
}
const failure = (code, status) => response({ error: { code, message: "Test", details: [] } }, status, { "Retry-After": "0" });

test("all generated methods map to the expected handler and valid examples", () => {
  const client = createClient(settings);
  const ajv = addFormats(new Ajv({ strict: false }));
  for (const [id, [method, path]] of Object.entries(operations)) {
    const actual = path.replace(/\{[^}]+\}/g, "sensitive").slice(1).split("/");
    assert.equal(matchRoute(method, actual)?.id, id);
    assert(!operationForV1(method, actual).includes("sensitive"));
    const op = spec.paths["/v1" + path][method.toLowerCase()];
    assert.equal(op.operationId, id);
    assert.equal(typeof client[id], "function");
    const body = op.requestBody?.content["application/json"];
    if (body?.example) assert(ajv.validate({ components: spec.components, ...body.schema }, body.example), id);
  }
  assert.equal(operationForV1("GET", ["unexpected", "sensitive"]), "UNKNOWN /v1");
});

test("retries reuse exactly one body and idempotency key", async () => {
  const calls = [];
  const client = createClient({ ...settings, retries: 2, fetch: async (url, init) => {
    calls.push([String(url), init.method, init.headers.get("Idempotency-Key"), init.body]);
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.get("Authorization"), "Bearer synthetic");
    if (calls.length === 1) return failure("rate_limited", 429);
    if (calls.length === 2) return failure("request_in_progress", 409);
    return response({ data: { quantity: 2 } }, 201);
  } });
  const key = randomUUID();
  await client.createQuote({ path: { event_id: eventId }, body: { quantity: 2 }, idempotencyKey: key });
  const expected = [settings.baseUrl + "/v1/public/events/" + eventId + "/quotes", "POST", key, '{"quantity":2}'];
  assert.deepEqual(calls, [expected, expected, expected]);
});

test("propagate conflicts, malformed responses and cancellation without retry", async () => {
  let calls = 0;
  const client = createClient({ ...settings, retries: 2, fetch: async () =>
    ++calls === 1 ? failure("version_conflict", 409) : new Response("bad gateway", { status: 503 }) });
  await assert.rejects(client.listEvents(), e => e instanceof HposError && e.code === "version_conflict" && !!e.requestId);
  await assert.rejects(client.listEvents(), { code: "invalid_response" });
  await assert.rejects(client.listEvents({ signal: AbortSignal.abort() }), { name: "AbortError" });
  assert.equal(calls, 2);
  assert.throws(() => createClient({ ...settings, baseUrl: "http://external.example" }));
  await assert.rejects(client.getBuyerOrder({ path: { order_token: ".." } }), /Invalid path/);
});

test("pagination preserves filters and sends opaque cursors once", async () => {
  const seen = [];
  const client = createClient({ ...settings, fetch: async url => {
    seen.push(url.searchParams.get("cursor"));
    assert.equal(url.searchParams.get("period"), "past");
    return response({ data: [seen.length], pagination: { next_cursor: seen.length === 1 ? "a+/b=" : null } });
  } });
  const values = [];
  for await (const value of paginate(cursor => client.listEvents({ query: { period: "past", cursor } }))) values.push(value);
  assert.deepEqual(values, [1, 2]);
  assert.deepEqual(seen, [null, "a+/b="]);
  assert.equal(listLimit(null), 50);
  assert.equal(listLimit("100"), 100);
  for (const input of ["0", "1.0", "1e1", "101", " 5", ""]) assert.equal(listLimit(input).status, 422);
});
