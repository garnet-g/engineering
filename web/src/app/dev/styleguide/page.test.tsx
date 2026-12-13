import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ShellPreview from "./[shell]/page";
import StyleguidePage from "./page";

afterEach(() => vi.unstubAllEnvs());

function notMock() {
  vi.stubEnv("SERVICES", "");
  vi.stubEnv("MOCK", "");
  vi.stubEnv("NODE_ENV", "production");
}

describe("/dev/styleguide", () => {
  it("styleguide 404 without MOCK", () => {
    notMock();
    expect(() => StyleguidePage()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it("renders in plain development (NODE_ENV=development, MOCK unset)", () => {
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "development");
    render(StyleguidePage());
    expect(screen.getByRole("heading", { level: 1, name: "Styleguide" })).toBeInTheDocument();
  });

  it("renders every component section with MOCK=1", () => {
    vi.stubEnv("MOCK", "1");
    render(StyleguidePage());
    expect(screen.getByRole("heading", { level: 1, name: "Styleguide" })).toBeInTheDocument();
    for (const id of ["button", "field", "job-card", "pagination", "modal", "menu", "layouts"]) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});

describe("/dev/styleguide/[shell]", () => {
  it("404s when not in mock mode", async () => {
    notMock();
    await expect(ShellPreview({ params: Promise.resolve({ shell: "engineer" }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it("404s for an unknown shell and renders a known one in mock mode", async () => {
    vi.stubEnv("MOCK", "1");
    await expect(ShellPreview({ params: Promise.resolve({ shell: "nope" }) })).rejects.toThrow(/404/);
    render(await ShellPreview({ params: Promise.resolve({ shell: "engineer" }) }));
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
  });
});
