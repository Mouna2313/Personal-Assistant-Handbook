// Builds the app as plain files in out/ for the backend to serve, then lists its inline scripts.
import { execSync } from "node:child_process";

execSync("npx next build", { stdio: "inherit", env: { ...process.env, STATIC_EXPORT: "1" } });
await import("./csp-hashes.mjs");
