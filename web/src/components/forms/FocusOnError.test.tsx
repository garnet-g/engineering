import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FormState } from "@/contracts/core";
import { Field } from "./Field";
import { FocusOnError } from "./FocusOnError";
import { FormErrors } from "./FormErrors";

const state = (over: Partial<FormState>): FormState => ({ status: "error", values: {}, errors: {}, formErrors: [], ...over });

function Form({ s }: { s: FormState }) {
  return (
    <form>
      <FocusOnError state={s} />
      <FormErrors state={s} />
      <Field name="name" label="Name" error={s.errors.name?.[0]} />
      <Field name="email" label="Email" error={s.errors.email?.[0]} />
    </form>
  );
}

describe("FocusOnError", () => {
  it("after a failed submit focuses the first invalid field, whose error is announced with it", () => {
    render(<Form s={state({ errors: { email: ["Enter an email address."] }, formErrors: ["Check the form."] })} />);
    const email = screen.getByLabelText("Email");
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription("Enter an email address.");
  });

  it("with only form errors focuses the error summary", () => {
    render(<Form s={state({ formErrors: ["Incorrect email or password"] })} />);
    expect(screen.getByRole("alert")).toHaveFocus();
  });

  it("moves focus again on every new failed result, and never on idle or ok", () => {
    const { rerender } = render(<Form s={state({ status: "idle" })} />);
    expect(document.body).toHaveFocus();
    rerender(<Form s={state({ status: "ok" })} />);
    expect(document.body).toHaveFocus();
    rerender(<Form s={state({ errors: { name: ["Enter your name."] } })} />);
    expect(screen.getByLabelText("Name")).toHaveFocus();
    screen.getByLabelText("Email").focus();
    rerender(<Form s={state({ errors: { name: ["Enter your name."] } })} />);
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });
});
