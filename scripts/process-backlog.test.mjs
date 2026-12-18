import { test } from "node:test";
import assert from "node:assert/strict";
import { processBacklog } from "./process-backlog.mjs";

test("drain consecutive batches until the queue is empty", async () => {
  let calls = 0;
  await processBacklog(async () => ({ has_more: ++calls < 3, recovered_jobs: 50 }));
  assert.equal(calls, 3);
});

test("pause after five batches even if more work remains", async () => {
  let calls = 0;
  await processBacklog(async () => {
    calls++;
    return { has_more: true, ticket_issuance: { issued: 1 } };
  });
  assert.equal(calls, 5);
});

test("stop if no work advanced, a request failed, or the time budget elapsed", async () => {
  let calls = 0;
  await processBacklog(async () => {
    calls++;
    return { has_more: true, ticket_issuance: { checked: 50, issued: 0, blocked: 0 } };
  });
  assert.equal(calls, 1);
  await assert.rejects(processBacklog(async () => { throw new Error("offline"); }), /offline/);
  let elapsed = 0;
  await processBacklog(async () => {
    elapsed += 5000;
    return { has_more: true, released_reservations: 50 };
  }, () => elapsed);
  assert.equal(elapsed, 10000);
});
