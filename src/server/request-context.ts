import { AsyncLocalStorage } from "node:async_hooks";
import type { PoolClient } from "pg";

interface RequestContext {
  id: string;
  databaseCalls: number;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

// Pool.query and checked-out transactions both use Client.query. Observe only
// the call count. Never read SQL, bindings, results or connection settings.
export function instrumentClient(client: PoolClient) {
  client.query = new Proxy(client.query, {
    apply(query, receiver, args) {
      const context = requestContext.getStore();
      if (context) context.databaseCalls++;
      return Reflect.apply(query, receiver, args);
    },
  });
}
