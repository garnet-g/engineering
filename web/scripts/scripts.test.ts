import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

describe("repo scripts", () => {
  it("root gitignore ignores web build output", () => {
    const lines = readFileSync(here("../../.gitignore"), "utf8").split(/\r?\n/).map((l) => l.trim());
    expect(lines).toContain("web/node_modules");
    expect(lines).toContain("web/.next");
  });

  const run = (fixture: string) =>
    spawnSync(process.execPath, [here("./check-budgets.mjs"), here(`./__fixtures__/${fixture}`)], {
      encoding: "utf8",
    });

  it("budget script fails on oversize fixture manifest", () => {
    expect(run("big").status).toBe(1);
  });

  it("budget script passes on small fixture manifest", () => {
    expect(run("small").status).toBe(0);
  });
});
