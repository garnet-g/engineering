import "server-only";
import type { FormState } from "@/contracts/core";
import { ApiError } from "./client";

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((m): m is string => typeof m === "string") : []);

/**
 * A refusal the user can act on, as a FormState: 422 `{ errors: { field: [message] }, formErrors?: [message] }`
 * and 409 `{ message }` (a conflict such as a second application). Anything else is rethrown.
 */
export function refusalAsForm(e: unknown): FormState {
  if (e instanceof ApiError && (e.status === 422 || e.status === 409) && e.body && typeof e.body === "object") {
    const body = e.body as { errors?: unknown; formErrors?: unknown; message?: unknown };
    const errors: Record<string, string[]> = {};
    if (body.errors && typeof body.errors === "object") {
      for (const [k, v] of Object.entries(body.errors)) {
        const list = strings(v);
        if (list.length) errors[k] = list;
      }
    }
    const formErrors = strings(body.formErrors);
    if (typeof body.message === "string") formErrors.push(body.message);
    if (Object.keys(errors).length || formErrors.length) return { status: "error", values: {}, errors, formErrors };
  }
  throw e;
}
