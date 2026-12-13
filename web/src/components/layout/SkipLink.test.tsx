import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkipLink } from "./SkipLink";

describe("SkipLink", () => {
  it("links to #main with the skip-link class", () => {
    render(<SkipLink />);
    const a = screen.getByRole("link", { name: /skip to content/i });
    expect(a).toHaveAttribute("href", "#main");
    expect(a).toHaveClass("skip-link");
  });
});
