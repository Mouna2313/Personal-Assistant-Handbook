import type { NextConfig } from "next";

// Where the NestJS API runs. The browser only ever talks to this app's own address;
// requests to /api are passed through, so the sign-in cookie stays on one origin.
const API_URL = process.env.API_URL || "http://localhost:4000";

// `npm run build:static` makes plain files in out/, which the backend serves in the deployed app.
// There the API is already on the same address, so nothing needs passing through.
const STATIC = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = STATIC
  ? { output: "export", trailingSlash: false }
  : {
      async rewrites() {
        return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
      },
    };

export default nextConfig;
