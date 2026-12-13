import type { ZodError } from "zod";

/** UTC instant as an ISO 8601 string, e.g. "2026-12-12T21:30:00Z". */
export type ISODate = string;

/** Whole currency units, e.g. { amount: 280000, currency: "KES" }. */
export type Money = { amount: number; currency: string };

export type Page<T> = { items: T[]; page: number; perPage: number; total: number };

/** Number of pages, at least 1. A non-positive perPage gives 1. */
export function pageCount(p: Page<unknown>): number {
  if (p.perPage <= 0) return 1;
  return Math.max(1, Math.ceil(p.total / p.perPage));
}

export function hasPrev(p: Page<unknown>): boolean {
  return p.page > 1;
}

export function hasNext(p: Page<unknown>): boolean {
  return p.page < pageCount(p);
}

export type FormState = {
  status: "idle" | "error" | "ok";
  values: Record<string, string>;
  errors: Record<string, string[]>;
  formErrors: string[];
  message?: string;
};

export function idleForm(values: Record<string, string> = {}): FormState {
  return { status: "idle", values, errors: {}, formErrors: [] };
}

/** First error message for a field, if any. */
export function formError(state: FormState, field: string): string | undefined {
  return state.errors[field]?.[0];
}

/** Map zod issues to field errors (by dotted path) and form-level errors (empty path). */
export function fromZodError(err: ZodError, values: Record<string, string>): FormState {
  const errors: Record<string, string[]> = {};
  const formErrors: string[] = [];
  for (const issue of err.issues) {
    if (issue.path.length === 0) {
      formErrors.push(issue.message);
      continue;
    }
    const key = issue.path.map(String).join(".");
    (errors[key] ??= []).push(issue.message);
  }
  return { status: "error", values, errors, formErrors };
}
