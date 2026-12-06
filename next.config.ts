import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Development access logs include complete paths, including buyer tokens.
  logging: { incomingRequests: false },
};

export default nextConfig;
