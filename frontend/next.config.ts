import type { NextConfig } from "next";

// Where the NestJS API runs. The browser only ever talks to this app's own address;
// requests to /api are passed through, so the sign-in cookie stays on one origin.
const API_URL = process.env.API_URL || "http://localhost:4000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
