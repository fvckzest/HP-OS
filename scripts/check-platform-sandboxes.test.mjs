import assert from "node:assert/strict";
import test from "node:test";
import { checkSquare, checkStripe } from "./check-platform-sandboxes.mjs";

test("Stripe never sends a live key and does not disclose rejected credentials", async () => {
  let called = false;
  const key = "sk_live_example";
  const result = await checkStripe(key, () => { called = true; });
  assert.equal(called, false);
  assert.equal(result.status, "error");
  assert.ok(!result.message.includes(key));
});

test("Stripe distinguishes authentication from connected-account access", async () => {
  const result = await checkStripe("sk_test_example", () => ({ accounts: {
    retrieve: async () => ({ id: "acct_test123" }),
    list: async () => { throw new Error("denied"); },
  } }));
  assert.equal(result.status, "partial");
});

test("Square checks the sandbox endpoint and configured active location", async () => {
  const result = await checkSquare("sandbox-secret", "location-a", async (url, options) => {
    assert.equal(url, "https://connect.squareupsandbox.com/v2/locations");
    assert.equal(options.redirect, "error");
    return { ok: true, json: async () => ({ locations: [{ id: "location-a", status: "INACTIVE" }] }) };
  });
  assert.equal(result.status, "error");
  assert.ok(!result.message.includes("sandbox-secret"));
});

test("Square fails closed for malformed responses and never reports fee settlement", async () => {
  assert.equal((await checkSquare("token", undefined, async () => ({ ok: true, json: async () => ({}) }))).status, "error");
  const result = await checkSquare("token", undefined, async () => ({ ok: true, json: async () => ({ locations: [] }) }));
  assert.equal(result.status, "ok");
  assert.match(result.message, /fee collection are not verified/);
});
