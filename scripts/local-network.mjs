import http from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const network = "hpos-loopback";
const binding = "com.docker.network.bridge.host_binding_ipv4";

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8" }).trim();
}

function localSocket() {
  const host = process.env.DOCKER_HOST || docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}");
  if (!host.startsWith("unix:///")) throw new Error("HP-OS requires a local Docker Unix socket.");
  return host.slice("unix://".length);
}

export function prepareNetwork() {
  localSocket();
  const names = docker("network", "ls", "--format", "{{.Name}}").split("\n");
  if (!names.includes(network)) {
    docker("network", "create", "--driver", "bridge", "--opt", binding + "=127.0.0.1", network);
  }
  const [config] = JSON.parse(docker("network", "inspect", network));
  if (config.Driver !== "bridge" || config.Options?.[binding] !== "127.0.0.1") {
    throw new Error("The HP-OS Docker network must bind published ports to 127.0.0.1.");
  }
}

export function checkBindings(ports) {
  for (const bindings of Object.values(ports)) {
    for (const { HostIp } of bindings ?? []) {
      if (HostIp !== "127.0.0.1" && HostIp !== "::1") {
        throw new Error("HP-OS has a non-local Docker port. Run pnpm local:stop, then pnpm local.");
      }
    }
  }
}

export function verifyNetwork(requireDatabase = true) {
  const names = docker("ps", "--filter", "label=com.supabase.cli.project=hp-os", "--format", "{{.Names}}").split("\n").filter(Boolean);
  if (requireDatabase && !names.includes("supabase_db_hp-os")) throw new Error("The local HP-OS database is unavailable.");
  for (const name of names) {
    checkBindings(JSON.parse(docker("inspect", "--format", "{{json .NetworkSettings.Ports}}", name)));
  }
}

// Some Docker Desktop versions ignore the bridge default. Set HostIp on
// each Supabase container creation request before Docker publishes a port.
export function bindLocalPorts(config) {
  const ports = config.HostConfig?.PortBindings ?? {};
  for (const bindings of Object.values(ports)) {
    for (const port of bindings ?? []) port.HostIp = "127.0.0.1";
  }
  return config;
}

export async function startOnLoopback(start) {
  const socketPath = localSocket();
  const directory = mkdtempSync(path.join(tmpdir(), "hpos-"));
  const socket = path.join(directory, "docker.sock");
  // Private, temporary Unix socket for this CLI invocation only.
  const server = http.createServer(async (req, res) => {
    try {
      const headers = { ...req.headers };
      let body;
      if (req.method === "POST" && /\/containers\/create(?:\?|$)/.test(req.url)) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        body = JSON.stringify(bindLocalPorts(JSON.parse(Buffer.concat(chunks).toString())));
        delete headers["transfer-encoding"];
        headers["content-length"] = String(Buffer.byteLength(body));
      }
      const upstream = http.request({ socketPath, method: req.method, path: req.url, headers, agent: false }, response => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      });
      upstream.on("error", () => res.destroy());
      if (body) upstream.end(body);
      else req.pipe(upstream);
    } catch {
      res.writeHead(502).end();
    }
  });
  try {
    server.listen(socket);
    await once(server, "listening");
    await start("unix://" + socket);
  } finally {
    server.close();
    server.closeAllConnections();
    rmSync(directory, { recursive: true, force: true });
  }
}
