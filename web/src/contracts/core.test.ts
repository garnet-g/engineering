import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formError, fromZodError, hasNext, hasPrev, idleForm, pageCount, type Page } from "./core";

const page = (total: number, perPage: number, p = 1): Page<number> => ({ items: [], page: p, perPage, total });

describe("page count math", () => {
  it("rounds up and never goes below one", () => {
    expect(pageCount(page(45, 20))).toBe(3);
    expect(pageCount(page(0, 20))).toBe(1);
    expect(pageCount(page(10, 0))).toBe(1);
    expect(pageCount(page(10, -5))).toBe(1);
  });

  it("reports neighbours", () => {
    expect(hasPrev(page(45, 20, 2))).toBe(true);
    expect(hasNext(page(45, 20, 2))).toBe(true);
    expect(hasPrev(page(45, 20, 1))).toBe(false);
    expect(hasNext(page(45, 20, 3))).toBe(false);
  });
});

describe("form state", () => {
  it("starts idle with given values", () => {
    expect(idleForm({ a: "1" })).toEqual({ status: "idle", values: { a: "1" }, errors: {}, formErrors: [] });
    expect(idleForm().values).toEqual({});
  });

  it("formError returns the first message for a field", () => {
    const s = { ...idleForm(), errors: { email: ["Bad", "Worse"] } };
    expect(formError(s, "email")).toBe("Bad");
    expect(formError(s, "name")).toBeUndefined();
  });

  it("fromZodError maps field and form errors", () => {
    const schema = z.object({ email: z.email("Enter a valid email"), age: z.number("Age must be a number") })
      .refine(() => false, "Something is wrong overall");
    const r = schema.safeParse({ email: "nope", age: "x" });
    expect(r.success).toBe(false);
    if (r.success) return;
    const s = fromZodError(r.error, { email: "nope", age: "x" });
    expect(s.status).toBe("error");
    expect(s.values).toEqual({ email: "nope", age: "x" });
    expect(s.errors.email).toEqual(["Enter a valid email"]);
    expect(s.errors.age).toEqual(["Age must be a number"]);

    const root = z.object({}).refine(() => false, "Form level").safeParse({});
    if (root.success) throw new Error("expected failure");
    expect(fromZodError(root.error, {}).formErrors).toEqual(["Form level"]);
  });
});
