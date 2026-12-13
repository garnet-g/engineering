// Fails if client bundles (.next/static) contain server secrets or the demo password marker.
// Usage: node scripts/check-secrets.mjs [staticDir]
import nextEnv from "@next/env";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
nextEnv.loadEnvConfig(root, false, { info: () => {}, error: console.error });
const dir = resolve(process.argv[2] ?? join(root, ".next", "static"));

if (!existsSync(dir)) {
  console.error(`check-secrets: ${dir} not found. Run "npm run build" first.`);
  process.exit(1);
}

const needles = [["engineers-demo", "engineers-demo"]];
for (const name of ["SESSION_SECRET", "API_BASE_URL"]) {
  const v = process.env[name];
  if (v && v.length >= 8) needles.push([`${name} value`, v]);
  else console.log(`check-secrets: skipped: ${name} not set`);
}

const walk = (d) =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const hits = [];
for (const file of walk(dir)) {
  if (/\.(woff2?|png|jpe?g|ico|webp|avif)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  for (const [label, needle] of needles) if (text.includes(needle)) hits.push(`${file}: contains ${label}`);
}
if (hits.length) {
  console.error(hits.join("\n"));
  process.exit(1);
}
console.log(`check-secrets: ok (${needles.length} markers checked)`);
