import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS } from "@/contracts/jobs";
import { alertDetails, alertTitle, filtersFromForm, filtersFromParam } from "./alerts";

describe("filtersFromParam (?from=)", () => {
  it("parses the job search query and resets page and sort", () => {
    const f = filtersFromParam({ from: "q=pumps&discipline=mechanical&location=kisumu&page=3&sort=salary&posted_within=7" });
    expect(f).toMatchObject({ q: "pumps", discipline: "mechanical", location: "kisumu", postedWithin: 7, page: 1, sort: "newest" });
  });

  it("hostile input gives defaults, never throws", () => {
    for (const from of [undefined, ["q=a", "q=b"], "%", "q=%00%01", "discipline=__proto__&location=constructor", `q=${"x".repeat(1001)}`, "salary_min=-5&page=abc"]) {
      const f = filtersFromParam({ from } as never);
      expect(f.discipline).toBeNull();
      expect(f.location).toBeNull();
      expect(f.page).toBe(1);
      expect(f.salaryMin).toBeNull();
    }
    expect(filtersFromParam({ from: "q=%00ok" }).q).toBe("ok");
  });
});

describe("filtersFromForm", () => {
  it("reads only the known fields and only strings", () => {
    const fd = new FormData();
    fd.append("q", "x");
    fd.append("discipline", "civil");
    fd.append("location", new Blob(["nairobi"]));
    fd.append("page", "9");
    expect(filtersFromForm(fd)).toEqual({ ...DEFAULT_FILTERS, q: "x", discipline: "civil" });
  });
});

describe("alert labels", () => {
  it("title and details in plain words", () => {
    const f = { ...DEFAULT_FILTERS, q: "bridges", discipline: "civil" as const, location: "nairobi" as const, remote: true, type: "contract" as const, salaryMin: 200_000, postedWithin: 7 as const };
    expect(alertTitle(f)).toBe("Civil engineering jobs in Nairobi matching “bridges”");
    expect(alertDetails(f)).toEqual(["Contract", "Remote only", "From KES 200k a month", "Past week"]);
    expect(alertTitle(DEFAULT_FILTERS)).toBe("Engineering jobs");
  });
});
