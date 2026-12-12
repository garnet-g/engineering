// Copies vendored browser assets from node_modules into app/static.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const nm = (p) => resolve(root, "node_modules", p);
const out = (p) => resolve(root, "app/static", p);

const files = [
  [nm("htmx.org/dist/htmx.min.js"), out("js/vendor/htmx.min.js")],
  [nm("alpinejs/dist/cdn.min.js"), out("js/vendor/alpine.min.js")],
  [
    nm("@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2"),
    out("fonts/bricolage-grotesque-latin-wght-normal.woff2"),
  ],
  [
    nm("@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2"),
    out("fonts/dm-sans-latin-wght-normal.woff2"),
  ],
];

for (const [src, dest] of files) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  console.log("vendored", dest.replace(root, "."));
}
