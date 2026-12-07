import Stripe from "stripe";
import { pathToFileURL } from "node:url";

// This command checks credentials only. It cannot confirm fee settlement.
export async function checkStripe(key, createClient = (value) => new Stripe(value)) {
  if (!key) return { status: "missing", message: "Set STRIPE_SECRET_KEY to a Stripe sandbox secret or restricted key." };
  if (!/^(sk|rk)_test_/.test(key)) return { status: "error", message: "STRIPE_SECRET_KEY must be a Stripe test key." };
  try {
    const stripe = createClient(key);
    const account = await stripe.accounts.retrieve();
    if (!/^acct_[a-zA-Z0-9]+$/.test(account.id ?? "")) throw new Error("Invalid account response");
    try {
      const accounts = await stripe.accounts.list({ limit: 1 });
      return { status: "ok", message: `Stripe sandbox authenticated. Account: ${account.id}. Connected-account access: available${accounts.data.length === 0 ? "; no connected accounts returned" : ""}.` };
    } catch {
      return { status: "partial", message: `Stripe sandbox authenticated. Account: ${account.id}. Connected-account access was not verified.` };
    }
  } catch {
    return { status: "error", message: "Stripe sandbox authentication failed or the service is unavailable." };
  }
}

export async function checkSquare(token, locationId, fetcher = fetch) {
  if (!token) return { status: "missing", message: "Set SQUARE_SANDBOX_ACCESS_TOKEN to the HP-OS application's sandbox access token." };
  try {
    const response = await fetcher("https://connect.squareupsandbox.com/v2/locations", {
      headers: { Authorization: `Bearer ${token}`, "Square-Version": "2026-01-22" },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Request failed");
    const data = await response.json();
    if (!Array.isArray(data.locations)) throw new Error("Invalid locations response");
    if (locationId && !data.locations.some((location) => location.id === locationId && location.status === "ACTIVE")) {
      return { status: "error", message: "Square sandbox authenticated, but the configured sandbox location was not active or found." };
    }
    return { status: "ok", message: `Square sandbox authenticated.${locationId ? " The configured location is active." : " No location was checked."} Application ownership and fee collection are not verified.` };
  } catch {
    return { status: "error", message: "Square sandbox authentication failed or the service is unavailable." };
  }
}

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.error("Could not load .env.local.");
      process.exitCode = 1;
      return;
    }
  }
  const results = await Promise.all([
    checkStripe(process.env.STRIPE_SECRET_KEY),
    checkSquare(process.env.SQUARE_SANDBOX_ACCESS_TOKEN, process.env.SQUARE_SANDBOX_LOCATION_ID),
  ]);
  for (const result of results) console.log(`${result.status.toUpperCase()}: ${result.message}`);
  console.log("These checks do not create payments or verify platform fee collection.");
  if (results.some((result) => result.status !== "ok")) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
