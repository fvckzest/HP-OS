// Preload in the local test driver only. Keep values, headers and URLs out of errors.
import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { matchRoute } from "../../src/server/v1-routes.ts";

const spec = JSON.parse(readFileSync(new URL("../../public/openapi.json", import.meta.url)));
const ajv = addFormats(new Ajv({ strict: false, allErrors: true }));
const validators = new Map();
const failures = new Set();
const covered = new Set();
const originalFetch = globalThis.fetch;

function validate(label, schema, value) {
  if (!validators.has(label)) validators.set(label, ajv.compile({ components: spec.components, ...schema }));
  const valid = validators.get(label);
  if (!valid(value)) {
    for (const e of valid.errors.slice(0, 4)) {
      failures.add(label + " " + e.instancePath + " " + e.message);
    }
  }
}

globalThis.fetch = async (input, init) => {
  const response = await originalFetch(input, init);
  const url = new URL(response.url);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/v1/")) return response;
  const method = init?.method ?? input.method ?? "GET";
  const route = matchRoute(method, url.pathname.slice(4).split("/"));
  if (!route) {
    if (response.ok) failures.add("Uncatalogued successful route");
    return response;
  }
  const operation = spec.paths["/v1" + route.template][method.toLowerCase()];
  const value = await response.clone().json().catch(() => null);
  if (!value?.request_id || value.request_id !== response.headers.get("x-request-id")) failures.add(route.id + " correlation");
  if (!response.ok) {
    validate("Failure", spec.components.schemas.Failure, value);
    return response;
  }
  // The replay test seeds an artificial pre-migration response directly in SQL.
  if (value?.data?.replay === "before-site-wide-namespace") return response;
  const declared = operation.responses[response.status];
  if (!declared) failures.add(route.id + " status " + response.status);
  else validate(route.id + " response", declared.content["application/json"].schema, value);
  if (operation.requestBody) validate(route.id + " input", operation.requestBody.content["application/json"].schema, JSON.parse(init.body));
  covered.add(route.id);
  return response;
};
process.on("exit", () => {
  console.log("Contract coverage:", [...covered].sort().join(" "));
  if (!covered.size) failures.add("No successful operations checked");
  for (const failure of failures) console.error("Contract mismatch:", failure);
  if (failures.size) process.exitCode = 1;
});
