import { setTimeout as sleep } from "node:timers/promises";
import type { components } from "./schema.js";

export interface ClientOptions {
  /** HTTPS origin or a loopback development origin. Do not append /v1. */
  baseUrl: string;
  apiKey: string;
  /** Overall deadline including any wait between attempts. Defaults to 15 seconds. */
  timeoutMs?: number;
  /** Extra attempts for a documented temporary failure. Defaults to zero. */
  retries?: 0 | 1 | 2;
  fetch?: typeof fetch;
}
export interface CallOptions { signal?: AbortSignal }
interface RequestOptions extends CallOptions {
  path?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  idempotencyKey?: string;
}

type Failure = components["schemas"]["Failure"]["error"];

export class HposError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: Failure["details"];
  readonly retryAfterSeconds: number | null;

  constructor(status: number, error: Failure, requestId: string | null, delay: number | null) {
    super(error.message);
    this.name = "HposError";
    this.status = status;
    this.code = error.code;
    this.details = error.details;
    this.requestId = requestId;
    this.retryAfterSeconds = delay;
  }
}

export function transport(options: ClientOptions) {
  const origin = new URL(options.baseUrl);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname);
  if ((origin.protocol !== "https:" && !(local && origin.protocol === "http:")) ||
    origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new TypeError("Supply an HTTPS origin or a local development origin.");
  }
  if (!options.apiKey?.trim()) throw new TypeError("Supply a server-side Site key.");
  const { retries = 0, timeoutMs = 15000, apiKey, fetch: send = globalThis.fetch } = options;
  if (![0, 1, 2].includes(retries) || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
    throw new RangeError("Invalid retry count or timeout.");
  }

  return async function request<T>(method: string, template: string, args: RequestOptions): Promise<T> {
    const path = template.replace(/\{(\w+)\}/g, (_, key: string) => {
      const part = args.path?.[key];
      if (!part || part === "." || part === ".." || /[\/\\]/.test(part)) throw new TypeError("Invalid path parameter " + key);
      return encodeURIComponent(part);
    });
    const url = new URL(path, origin);
    for (const [key, value] of Object.entries(args.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const headers = new Headers({ Authorization: "Bearer " + apiKey, Accept: "application/json" });
    const body = JSON.stringify(args.body);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    if (args.idempotencyKey) headers.set("Idempotency-Key", args.idempotencyKey);
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = args.signal ? AbortSignal.any([timeout, args.signal]) : timeout;
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      const response = await send(url, { method, headers, body, signal, cache: "no-store", redirect: "error" });
      const requestId = response.headers.get("x-request-id");
      const value = await response.json().catch(() => null);
      signal.throwIfAborted();
      if (!requestId || value?.request_id !== requestId ||
        (response.ok ? !Object.hasOwn(value, "data") : typeof value?.error?.code !== "string" ||
          typeof value?.error?.message !== "string" || !Array.isArray(value?.error?.details))) {
        throw new HposError(response.status, { code: "invalid_response", message: "Invalid HP-OS response.", details: [] }, requestId, null);
      }
      if (response.ok) return value as T;
      const raw = response.headers.get("retry-after");
      const delay = raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null;
      const retryable = response.status === 429 || response.status === 503 ||
        (response.status === 409 && value.error.code === "request_in_progress");
      if (attempt >= retries || !retryable || delay === null || delay * 1000 >= timeoutMs ||
        (method !== "GET" && !args.idempotencyKey)) {
        throw new HposError(response.status, value.error, requestId, delay);
      }
      await sleep(delay * 1000, undefined, { signal });
    }
  };
}
