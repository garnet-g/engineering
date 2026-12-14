import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StepState } from "./fields";
import { UPLOAD_DONE_EVENT } from "@/features/uploads/UploadField";
import { AUTOSAVE_MS, StepForm } from "./StepForm";

const save = vi.fn<(step: string, prev: StepState, fd: FormData) => Promise<StepState>>();
vi.mock("./actions", () => ({ saveStepAction: (...a: [string, StepState, FormData]) => save(...a) }));

const completeness = { percent: 57, missing: [{ step: "portfolio" as const, label: "Add a piece of work" }] };
const initial: StepState & { completeness: typeof completeness } = {
  status: "idle",
  values: { headline: "Old", discipline: "Civil", subDiscipline: "", yearsExperience: "", location: "Nairobi", bio: "" },
  errors: {},
  formErrors: [],
  completeness,
};

beforeEach(() => {
  save.mockReset();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => vi.useRealTimers());

describe("StepForm", () => {
  it("saves itself after a pause, shows the Saved tick and the new percent, and does not move focus", async () => {
    save.mockImplementation(async (_s, _p, fd) => ({
      status: "ok",
      values: { ...Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])) },
      errors: {},
      formErrors: [],
      message: "Saved",
      completeness: { percent: 71, missing: [] },
      savedAt: Date.UTC(2026, 11, 14, 9, 5),
    }));
    render(<StepForm step="basics" initial={initial} />);
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "57");
    const headline = screen.getByLabelText(/Headline/);
    headline.focus();
    fireEvent.input(headline, { target: { value: "Bridge engineer" } });
    expect(save).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_MS);
    });
    await act(async () => {});
    expect(save).toHaveBeenCalledTimes(1);
    const [step, , fd] = save.mock.calls[0]!;
    expect(step).toBe("basics");
    expect(fd.get("headline")).toBe("Bridge engineer");
    expect(fd.get("autosave")).toBe("1");
    expect(screen.getByRole("status")).toHaveTextContent("Saved at 12:05");
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "71");
    expect(headline).toHaveFocus();
    expect(headline).toHaveValue("Bridge engineer");
  });

  it("an autosave that fails shows errors without stealing focus", async () => {
    save.mockResolvedValue({ status: "error", values: { headline: "", autosave: "1" }, errors: { headline: ["Enter a headline."] }, formErrors: [] });
    render(<StepForm step="basics" initial={initial} />);
    const sub = screen.getByLabelText("Specialism");
    sub.focus();
    fireEvent.input(sub, { target: { value: "x" } });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_MS);
    });
    await act(async () => {});
    expect(screen.getByText("Enter a headline.")).toBeInTheDocument();
    expect(sub).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Not saved. Check the highlighted fields.");
  });

  it("saves as soon as an upload finishes, but not while one is running", async () => {
    save.mockResolvedValue({ status: "ok", values: {}, errors: {}, formErrors: [], completeness, savedAt: 1 });
    const { container } = render(<StepForm step="preferences" initial={{ ...initial, values: { availability: "Available now" } }} />);
    const f = container.querySelector("form")!;
    f.setAttribute("data-uploading", "true");
    await act(async () => {
      f.dispatchEvent(new CustomEvent(UPLOAD_DONE_EVENT, { bubbles: true }));
    });
    expect(save).not.toHaveBeenCalled();
    f.removeAttribute("data-uploading");
    await act(async () => {
      f.dispatchEvent(new CustomEvent(UPLOAD_DONE_EVENT, { bubbles: true }));
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![2].get("autosave")).toBe("1");
  });

  it("list steps do not autosave (rows would shift under the cursor)", async () => {
    render(<StepForm step="education" initial={{ ...initial, values: {} }} />);
    fireEvent.input(screen.getByLabelText("School or university"), { target: { value: "Coast Polytechnic" } });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_MS * 3);
    });
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("group", { name: /Add a qualification/ })).toBeInTheDocument();
  });
});
