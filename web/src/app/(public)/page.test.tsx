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

  it("is page content only: the shell (header, main, footer) comes from the (public) layout", () => {
    const { container } = render(<Home />);
    expect(container.querySelector("header, footer, main")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Engineering jobs/);
  });

  it("links disciplines through the route table", () => {
    render(<Home />);
    expect(screen.getByRole("link", { name: /Civil/ })).toHaveAttribute("href", "/jobs/discipline/civil");
  });
});

describe("home accessibility", () => {
  it("keeps a visible focus indicator on the search fields", () => {
    render(<Home />);
    const input = screen.getByLabelText(/what/i);
    expect(input.className).not.toContain("focus:outline-none");
    expect(input.closest("label")).toHaveClass("focus-within:outline");
  });
});
