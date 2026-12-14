// Runs after `next build` with STATIC_EXPORT=1. Next.js puts small scripts inside each page, and the
// backend's Content-Security-Policy blocks any script it was not told about. This lists a hash of every
// inline script in out/ so the backend can allow exactly those, and no others.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = new URL("../out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith(".html") ? [path] : [];
  });
}

const hashes = new Set();
for (const file of htmlFiles(OUT)) {
  const html = readFileSync(file, "utf8");
  // Scripts with a src are files, already allowed by 'self'. Only inline ones need a hash.
  for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || !body) continue;
    hashes.add(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
}

writeFileSync(join(OUT, "csp-hashes.json"), JSON.stringify([...hashes].sort()));
console.log(`csp-hashes.json: ${hashes.size} inline scripts`);
