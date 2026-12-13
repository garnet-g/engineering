import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("with href renders link with min-h-11", () => {
    render(<Button href="/jobs">Browse jobs</Button>);
    const a = screen.getByRole("link", { name: "Browse jobs" });
    expect(a.tagName).toBe("A");
    expect(a).toHaveAttribute("href", "/jobs");
    expect(a).toHaveClass("min-h-11");
  });

  it("renders a type=button by default with min-h-11", () => {
    render(<Button>Save</Button>);
    const b = screen.getByRole("button", { name: "Save" });
    expect(b).toHaveAttribute("type", "button");
    expect(b).toHaveClass("min-h-11");
  });

  it("primary uses accent dark behind white text", () => {
    render(<Button>Apply</Button>);
    const b = screen.getByRole("button", { name: "Apply" });
    expect(b).toHaveClass("bg-accent-dark", "text-white");
    expect(b.className.split(/\s+/)).not.toContain("bg-accent");
  });

  it("a disabled link loses its href and is aria-disabled", () => {
    render(
      <Button href="/next" disabled>
        Next
      </Button>,
    );
    const a = screen.getByText("Next").closest("a")!;
    expect(a).not.toHaveAttribute("href");
    expect(a).toHaveAttribute("aria-disabled", "true");
  });
});
