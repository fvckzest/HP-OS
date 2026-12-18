# HP-OS Site client

Use Node.js 22.6 or later on the Site backend. This package uses the built-in Fetch API. Keep the Site key on the server.

Install the local package with `npm install ./hpos-client-0.2.0.tgz`. Set `HPOS_API_BASE_URL` to the API origin without `/v1`. Set `HPOS_SITE_API_KEY` in the server environment.

```js
import { createClient, HposError } from "@hpos/client";

const api = createClient({
  baseUrl: process.env.HPOS_API_BASE_URL,
  apiKey: process.env.HPOS_SITE_API_KEY,
});

try {
  const page = await api.listEvents({ query: { limit: 5 } });
  console.log(page.request_id, page.data.length);
} catch (error) {
  if (!(error instanceof HposError)) throw error;
  console.error(error.requestId, error.status, error.code);
}
```

The server serves the OpenAPI document at `/openapi.json`. The [API reference](https://app.notion.com/p/42e13b64432b81d5bdf2d24d3fbeca3c) includes pagination and retry examples for authorized developers.
