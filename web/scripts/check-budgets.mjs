// Enforces gzip size budgets from budgets.json against a Next build manifest.
// Usage: node scripts/check-budgets.mjs [buildDir]   (default: .next)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = resolve(process.argv[2] ?? join(root, ".next"));
const budgets = JSON.parse(readFileSync(join(root, "budgets.json"), "utf8"));

const manifestPath = join(buildDir, "app-build-manifest.json");
if (!existsSync(manifestPath)) {
  console.error(`check-budgets: ${manifestPath} not found. Run "npm run build" first.`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

const sizeCache = new Map();
const gzKb = (file) => {
  if (!sizeCache.has(file)) {
    const p = join(buildDir, file);
    sizeCache.set(file, existsSync(p) ? gzipSync(readFileSync(p)).length / 1024 : 0);
  }
  return sizeCache.get(file);
};

const toRoute = (key) => {
  const r = key.replace(/\/(page|route)$/, "").replace(/\/\(.*?\)/g, "");
  return r === "" ? "/" : r;
};

const rows = [];
for (const [key, files] of Object.entries(manifest.pages ?? {})) {
  if (!/\/page$/.test(key) && key !== "/page") continue; // only page entries
  // Layout entries on the page's path carry shared CSS and JS; include them.
  const dirOf = (k) => k.slice(0, k.lastIndexOf("/"));
  const pageDir = dirOf(key);
  const layouts = Object.entries(manifest.pages).filter(
    ([k]) => k.endsWith("/layout") && (pageDir === dirOf(k) || pageDir.startsWith(`${dirOf(k)}/`)),
  );
  const unique = [...new Set([...files, ...layouts.flatMap(([, f]) => f)])];
  const js = unique.filter((f) => f.endsWith(".js")).reduce((n, f) => n + gzKb(f), 0);
  const css = unique.filter((f) => f.endsWith(".css")).reduce((n, f) => n + gzKb(f), 0);
  const route = toRoute(key);
  const isApp = budgets.appPrefixes.some((p) => route === p || route.startsWith(`${p}/`));
  const jsLimit = isApp ? budgets.appJsKb : budgets.publicJsKb;
  rows.push({ route, js, jsLimit, css, cssLimit: budgets.cssKb, over: js > jsLimit || css > budgets.cssKb });
}

const fmt = (n) => n.toFixed(1).padStart(7);
console.log("route".padEnd(30), "js KB".padStart(7), "limit".padStart(7), "css KB".padStart(7), "limit".padStart(7), "status");
for (const r of rows) {
  console.log(r.route.padEnd(30), fmt(r.js), fmt(r.jsLimit), fmt(r.css), fmt(r.cssLimit), r.over ? "OVER" : "ok");
}
if (rows.length === 0) {
  console.error("check-budgets: no page entries found in manifest.");
  process.exit(1);
}
if (rows.some((r) => r.over)) {
  console.error("check-budgets: budget exceeded.");
  process.exit(1);
}
