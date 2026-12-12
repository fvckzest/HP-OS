import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { bindLocalPorts, checkBindings } from "./local-network.mjs";

test("all published ports must be loopback-only", () => {
  const ports = { private: null, db: [{ HostIp: "127.0.0.1" }, { HostIp: "::1" }] };
  checkBindings(ports);
  for (const HostIp of ["", "0.0.0.0", "::", "192.168.0.10"]) {
    assert.throws(() => checkBindings({ ...ports, studio: [{ HostIp }] }), /non-local/);
  }
});

test("the benchmark rejects other targets before setup or cleanup", () => {
  const result = spawnSync(process.execPath, ["scripts/benchmark-event-fanout.mjs"], {
    encoding: "utf8", timeout: 5000,
    env: { ...process.env, HPOS_DATABASE_URL: "postgresql://database.invalid/postgres" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires the dedicated local database/);
  assert.doesNotMatch(result.stderr, /cleanup failed|ENOTFOUND/);
});

test("startup sets every published port explicitly, including Docker Desktop defaults", () => {
  const ports = { "5432/tcp": [{ HostIp: "", HostPort: "54322" }], "3000/tcp": [{ HostPort: "54323" }] };
  const config = bindLocalPorts({ HostConfig: { PortBindings: ports } });
  checkBindings(config.HostConfig.PortBindings);
  assert.deepEqual(ports["5432/tcp"], [{ HostIp: "127.0.0.1", HostPort: "54322" }]);
  assert.equal(ports["3000/tcp"][0].HostIp, "127.0.0.1");
});
