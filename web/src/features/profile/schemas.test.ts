// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseStep } from "./schemas";

function certs(body: string, number = "A-1"): FormData {
  const fd = new FormData();
  fd.append("registration.body", body);
  fd.append("registration.number", number);
  return fd;
}

describe("parseStep certifications: registration body", () => {
  it("accepts the listed bodies and none", () => {
    for (const body of ["EBK", "IEK"]) expect(parseStep("certifications", certs(body)).ok, body).toBe(true);
    expect(parseStep("certifications", certs("", "")).ok).toBe(true);
  });

  it("refuses inherited object keys (constructor, __proto__, toString, hasOwnProperty)", () => {
    for (const body of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "ebk"]) {
      const r = parseStep("certifications", certs(body));
      expect(r.ok, body).toBe(false);
      if (!r.ok) expect(r.state.errors["registration.body"], body).toEqual(["Choose a registration body."]);
    }
  });
});
