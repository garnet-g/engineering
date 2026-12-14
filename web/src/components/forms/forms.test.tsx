import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FormState } from "@/contracts/core";
import { Checkbox } from "./Checkbox";
import { Chip } from "./Chip";
import { Field } from "./Field";
import { FormErrors } from "./FormErrors";
import { Radio } from "./Radio";
import { Select } from "./Select";
import { Stepper } from "./Stepper";
import { SubmitButton } from "./SubmitButton";

describe("Field", () => {
  it("links error to input via aria-describedby", () => {
    render(<Field name="email" label="Email address" hint="We never share it." error="Enter an email address." />);
    const input = screen.getByLabelText("Email address");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "f-email-hint f-email-error");
    expect(document.getElementById("f-email-error")).toHaveTextContent("Enter an email address.");
    expect(input).toHaveAccessibleDescription("We never share it. Enter an email address.");
  });

  it("has no aria-invalid or describedby without hint or error", () => {
    render(<Field name="title" label="Job title" />);
    const input = screen.getByLabelText("Job title");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("marks required fields in the label and renders a textarea", () => {
    render(<Field name="cover" label="Cover letter" type="textarea" required />);
    const ta = screen.getByLabelText(/Cover letter/);
    expect(ta.tagName).toBe("TEXTAREA");
    expect(screen.getByText("(required)")).toBeInTheDocument();
  });
});

describe("Select", () => {
  it("wires error and keeps the selected value", () => {
    render(<Select name="body" label="Registration body" options={["EBK", "ERB"]} placeholder="Choose one" defaultValue="ERB" error="Choose a body." />);
    const select = screen.getByLabelText("Registration body") as HTMLSelectElement;
    expect(select.value).toBe("ERB");
    expect(select).toHaveAttribute("aria-describedby", "f-body-error");
    expect(select).toHaveAttribute("aria-invalid", "true");
  });
});

describe("Checkbox", () => {
  it("wires error", () => {
    render(<Checkbox name="terms" label="I accept the terms" error="Accept the terms to continue." />);
    const box = screen.getByRole("checkbox", { name: "I accept the terms" });
    expect(box).toHaveAttribute("aria-describedby", "f-terms-error");
    expect(box).toHaveAttribute("aria-invalid", "true");
  });
});

describe("Radio", () => {
  it("groups options under a legend and wires the error to each option", () => {
    render(
      <Radio
        name="type"
        legend="Job type"
        options={[
          ["full_time", "Full-time"],
          ["contract", "Contract"],
        ]}
        defaultValue="contract"
        error="Choose a job type."
      />,
    );
    expect(screen.getByRole("group", { name: "Job type" })).toBeInTheDocument();
    const contract = screen.getByRole("radio", { name: "Contract" });
    expect(contract).toBeChecked();
    expect(contract).toHaveAttribute("aria-describedby", "f-type-error");
  });
});

describe("FormErrors", () => {
  it("renders formErrors in role=alert", () => {
    const state: FormState = { status: "error", values: {}, errors: {}, formErrors: ["Email or password is wrong."] };
    render(<FormErrors state={state} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Email or password is wrong.");
  });

  it("renders nothing without form errors", () => {
    const { container } = render(<FormErrors state={{ status: "idle", values: {}, errors: {}, formErrors: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("SubmitButton", () => {
  it("is a submit button, not busy when idle", () => {
    render(
      <form>
        <SubmitButton>Save</SubmitButton>
      </form>,
    );
    const b = screen.getByRole("button", { name: "Save" });
    expect(b).toHaveAttribute("type", "submit");
    expect(b).toHaveAttribute("aria-busy", "false");
    expect(b).not.toBeDisabled();
  });
});

describe("Chip", () => {
  it("link chip marks current; button chip uses aria-pressed", () => {
    render(
      <>
        <Chip href="/jobs?discipline=civil" active>
          Civil
        </Chip>
        <Chip>Remote</Chip>
      </>,
    );
    expect(screen.getByRole("link", { name: "Civil" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Remote" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("Stepper", () => {
  it("marks done, current and todo steps", () => {
    render(
      <Stepper
        label="Profile steps"
        current="education"
        steps={[
          { key: "basics", label: "Basics", href: "/me/profile/basics" },
          { key: "education", label: "Education", href: "/me/profile/education" },
          { key: "skills", label: "Skills" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: /Basics/ })).toHaveAttribute("href", "/me/profile/basics");
    expect(screen.getByText("Education").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("link", { name: /Education/ })).toBeNull();
  });

  it("the scrolling list contains its own screen-reader text (absolute spans would otherwise widen a phone page)", () => {
    render(<Stepper current="b" steps={[{ key: "a", label: "A" }, { key: "b", label: "B" }]} />);
    expect(screen.getByRole("list")).toHaveClass("relative", "overflow-x-auto");
  });
});
