// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./check-secrets.mjs", import.meta.url));
const budgets = fileURLToPath(new URL("./check-budgets.mjs", import.meta.url));
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function staticDir(content: string) {
  const d = mkdtempSync(join(tmpdir(), "secrets-"));
  dirs.push(d);
  mkdirSync(join(d, "chunks"));
  writeFileSync(join(d, "chunks", "a.js"), content);
  return d;
}
const run = (dir: string, env: Record<string, string>) =>
  spawnSync(process.execPath, [script, dir], {
    encoding: "utf8",
    env: { ...process.env, SESSION_SECRET: "", API_BASE_URL: "", ...env },
  });

describe("check-secrets", () => {
  it("fails when a bundle contains SESSION_SECRET's value", () => {
    const r = run(staticDir('var s="planted-needle-value-123";'), { SESSION_SECRET: "planted-needle-value-123" });
    expect(r.status).toBe(1);
  });

  it("passes on a clean bundle", () => {
    expect(run(staticDir("var a=1;"), { SESSION_SECRET: "planted-needle-value-123" }).status).toBe(0);
  });

  it("says so when a secret is unset", () => {
    const r = run(staticDir("var a=1;"), {});
    expect(r.stdout).toContain("skipped: SESSION_SECRET not set");
  });

  it("budget script fails for a missing build dir", () => {
    const r = spawnSync(process.execPath, [budgets, join(tmpdir(), "does-not-exist-xyz")], { encoding: "utf8" });
    expect(r.status).toBe(1);
  });
});
