export { createClient } from "./client.js";
export { HposError, type ClientOptions } from "./transport.js";
export type { components, operations, paths } from "./schema.js";

/** Fetch pages lazily. A caller can stop at any item without fetching another page. */
export async function* paginate<T>(
  load: (cursor?: string) => Promise<{ data: T[]; pagination: { next_cursor: string | null } }>,
): AsyncGenerator<T> {
  let cursor: string | undefined;
  do {
    const page = await load(cursor);
    yield* page.data;
    if (page.pagination.next_cursor === cursor) throw new Error("HP-OS returned the same cursor twice.");
    cursor = page.pagination.next_cursor ?? undefined;
  } while (cursor);
}
