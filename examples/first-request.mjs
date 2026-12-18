// Run on the Site backend. Keep the key and buyer links out of browser code.
import { createClient, HposError } from "../sdk/dist/index.js";

const apiKey = process.env.HPOS_SITE_API_KEY;
if (!apiKey) throw new Error("Set HPOS_SITE_API_KEY in the server environment.");
const client = createClient({
  baseUrl: process.env.HPOS_API_BASE_URL ?? "http://127.0.0.1:3000",
  apiKey,
});
try {
  const page = await client.listEvents({ query: { limit: 5, period: "current" } });
  console.log("Request", page.request_id);
  if (!page.data.length) console.log("Connected. No current published Events.");
  for (const event of page.data) console.log(event.title, event.starts_at, event.sales_status);
} catch (error) {
  if (error instanceof HposError) console.error(error.status, error.code, error.requestId);
  else console.error("Could not reach the API. Check the origin and timeout.");
  process.exitCode = 1;
}
