import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Modal } from "./Modal";

function Example() {
  return (
    <Modal title="Withdraw application?" triggerLabel="Withdraw application">
      <p>The employer will no longer see your application.</p>
      <button type="button" data-modal-close>
        Keep it
      </button>
      <button type="button">Withdraw</button>
    </Modal>
  );
}

describe("Modal", () => {
  it("opens a labelled modal dialog and focuses inside it", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Withdraw application" }));
    const dialog = screen.getByRole("dialog", { name: "Withdraw application?" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("traps focus", () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Withdraw application" }));
    const close = screen.getByRole("button", { name: "Close" });
    const last = screen.getByRole("button", { name: "Withdraw" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
  });

  it("Escape closes and returns focus to the trigger", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Withdraw application" });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("an element marked data-modal-close closes it", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Withdraw application" });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
