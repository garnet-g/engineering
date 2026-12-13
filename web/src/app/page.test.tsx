import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("home shell", () => {
  it("renders hero search form posting to /jobs", () => {
    render(<Home />);
    const input = screen.getByLabelText(/what/i);
    expect(input).toHaveAttribute("name", "q");
    const form = input.closest("form");
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/jobs");
  });

  it("has no gradient text or announcement pill", () => {
    const { container } = render(<Home />);
    expect(container.querySelector('[class*="bg-clip-text"]')).toBeNull();
    expect(screen.queryByText(/^new$/i)).toBeNull();
  });
});

describe("home accessibility", () => {
  it("keeps a visible focus indicator on the search input", () => {
    render(<Home />);
    expect(screen.getByLabelText(/what/i).className).not.toContain("focus:outline-none");
  });

  it("has a main landmark that the skip link targets", () => {
    const { container } = render(<Home />);
    expect(container.querySelector("main#main")).not.toBeNull();
  });
});
