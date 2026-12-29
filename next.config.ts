import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The hosted PostgreSQL connection verifies the Supabase root certificate.
  outputFileTracingIncludes: {
    "/v1/*": ["./supabase/certs/supabase-root-2021.crt"],
    "/api/cron/process": ["./supabase/certs/supabase-root-2021.crt"],
    "/api/sandbox/recovery": ["./supabase/certs/supabase-root-2021.crt"],
    "/.well-known/workflow/**": ["./supabase/certs/supabase-root-2021.crt"],
  },
  // Development access logs include complete paths, including buyer tokens.
  logging: { incomingRequests: false },
};

export default withWorkflow(nextConfig);
