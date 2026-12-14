import { fireEvent, render, screen } from "@testing-library/react";
import Link from "next/link";
import { describe, expect, it } from "vitest";
import { Menu } from "./Menu";

function Example() {
  return (
    <Menu label="Account menu" trigger={<span>WK</span>}>
      <Link href="/me/profile">Your profile</Link>
      <Link href="/me">Dashboard</Link>
      <button type="button">Log out</button>
    </Menu>
  );
}

describe("Menu", () => {
  it("is closed until the trigger is pressed, then focuses the first item", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Account menu" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Your profile" })).toHaveFocus();
  });

  it("Escape returns focus to trigger", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Account menu" });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole("link", { name: "Dashboard" }), { key: "Escape" });
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("arrow keys move between items and wrap", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const first = screen.getByRole("link", { name: "Your profile" });
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(screen.getByRole("button", { name: "Log out" })).toHaveFocus();
  });

  it("Tab from the last item wraps to the first (focus stays in the menu)", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const last = screen.getByRole("button", { name: "Log out" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(screen.getByRole("link", { name: "Your profile" })).toHaveFocus();
  });

  it("a click outside closes it", () => {
    render(
      <div>
        <Example />
        <p>outside</p>
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.pointerDown(screen.getByText("outside"));
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
  });
});
