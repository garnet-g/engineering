import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StyleguidePage from "./page";

afterEach(() => vi.unstubAllEnvs());

describe("/dev/styleguide", () => {
  it("styleguide 404 without MOCK", () => {
    vi.stubEnv("MOCK", "");
    expect(() => StyleguidePage()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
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
