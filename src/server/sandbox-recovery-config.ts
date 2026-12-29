// The experimental workflow may operate only on the dedicated test database.
export function sandboxRecoveryAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV !== "production" || env.VERCEL_ENV !== "preview" || env.HPOS_SANDBOX_RECOVERY !== "enabled") return false;
  try {
    const url = new URL(env.HPOS_DATABASE_URL ?? "");
    return url.protocol === "postgresql:" && url.pathname === "/hpos_hosted_sandbox"
      && url.username === "hpos_sandbox_api.unbomhcyaggikciucbnf"
      && url.hostname === "aws-2-us-east-1.pooler.supabase.com"
      && url.port === "5432" && !!url.password && !url.hash
      && [...url.searchParams.keys()].sort().join(",") === "sslmode,sslrootcert"
      && url.searchParams.get("sslmode") === "verify-full"
      && url.searchParams.get("sslrootcert") === "supabase/certs/supabase-root-2021.crt";
  } catch { return false; }
}
