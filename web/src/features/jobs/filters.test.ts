import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS } from "@/contracts/jobs";
import { filtersToQuery, isFiltered, parseJobFilters, searchParamsRecord } from "./filters";

/** What Next gives a page as `searchParams` for a raw query string. */
const sp = (query: string) => searchParamsRecord(new URLSearchParams(query));

describe("parseJobFilters keeps valid values", () => {
  it("reads every known filter", () => {
    expect(
      parseJobFilters({
        q: "  structural   engineer ",
        discipline: "Civil",
        location: "nairobi",
        type: "contract",
        remote: "1",
        salary_min: "100000",
        salary_max: "300000",
        posted_within: "7",
        sort: "salary",
        page: "3",
      }),
    ).toEqual({
      q: "structural engineer",
      discipline: "civil",
      location: "nairobi",
      type: "contract",
      remote: true,
      salaryMin: 100000,
      salaryMax: 300000,
      postedWithin: 7,
      sort: "salary",
      page: 3,
    });
  });

  it("gives the defaults for no params", () => {
    expect(parseJobFilters({})).toEqual(DEFAULT_FILTERS);
  });
});

// Review Focus 2 plus the Flask HOSTILE list.
const HOSTILE = [
  "page=0", "page=-3", "page=abc", "page=999999", "page=" + "9".repeat(5000), "page=1e5", "page=%C2%B2", "page=",
  "salary_min=abc", "salary_min=-5", "salary_max=-1",
  "q=" + "x".repeat(600), "q=%00", "q=%F0%9F%9A%A7%20engineer", "q=%ff%fe", "q=%E0%A4", "q=%", "q=%zz",
  "discipline=civil&discipline=software", "discipline=astrology", "page=2&page=abc", "page=abc&page=2",
  "location=%3Cscript%3E", "type=" + "y".repeat(2000), "sort=../../etc", "sort=price;%20drop", "posted_within=99999999999",
  "posted_within=3", "remote=%00", "remote=maybe", "q=%3Cscript%3Ealert(1)%3C/script%3E",
];

describe("parseJobFilters never throws on hostile input", () => {
  it.each(HOSTILE)("%s", (query) => {
    const f = parseJobFilters(sp(query));
    expect(f.page).toBeGreaterThanOrEqual(1);
    expect(f.page).toBeLessThanOrEqual(100_000);
    expect(Array.from(f.q).length).toBeLessThanOrEqual(100);
    expect(f.q).not.toMatch(/[\u0000-\u001f\u007f]/);
  });

  it.each([
    "page=0", "page=-3", "page=abc", "page=1e5", "page=%C2%B2", "salary_min=abc", "salary_min=-5", "discipline=astrology",
    "location=%3Cb%3E", "type=" + "x".repeat(600), "sort=price;%20drop", "posted_within=3", "remote=maybe",
  ])("%s falls back to the defaults", (query) => {
    expect(parseJobFilters(sp(query))).toEqual(DEFAULT_FILTERS);
  });

  it("clamps huge pages", () => {
    expect(parseJobFilters(sp("page=999999")).page).toBe(100_000);
    expect(parseJobFilters(sp("page=" + "9".repeat(5000))).page).toBe(100_000);
  });

  it("uses the first value of a repeated param", () => {
    expect(parseJobFilters(sp("page=abc&page=2")).page).toBe(1);
    expect(parseJobFilters(sp("page=2&page=abc")).page).toBe(2);
    expect(parseJobFilters({ discipline: ["software", "civil"] }).discipline).toBe("software");
    expect(parseJobFilters({ page: [] }).page).toBe(1);
  });

  it("cleans and cuts q to 100 characters", () => {
    expect(parseJobFilters(sp("q=" + "a".repeat(600))).q).toBe("a".repeat(100));
    expect(parseJobFilters({ q: "pipe\u0000line\u001b" }).q).toBe("pipeline");
    expect(parseJobFilters({ q: "a b c" }).q).toBe("a b c");
    // Emoji count as one character each and are never split in half.
    expect(Array.from(parseJobFilters({ q: "🚧".repeat(150) }).q)).toHaveLength(100);
    expect(parseJobFilters(sp("q=%ff%fe")).q).toBe("��");
  });

  it("ignores values that are not strings and hostile objects", () => {
    expect(parseJobFilters({ page: 5 as unknown as string })).toEqual(DEFAULT_FILTERS);
    const hostile = new Proxy({}, { get: () => { throw new Error("boom"); } });
    expect(parseJobFilters(hostile)).toEqual(DEFAULT_FILTERS);
    expect(parseJobFilters(null as unknown as Record<string, string>)).toEqual(DEFAULT_FILTERS);
  });
});

describe("filtersToQuery and isFiltered", () => {
  it("drops defaults and uses URL names", () => {
    const f = { ...DEFAULT_FILTERS, q: "pump", discipline: "civil" as const, remote: true, salaryMin: 100000, postedWithin: 7 as const, page: 2 };
    expect(filtersToQuery(f)).toEqual({ q: "pump", discipline: "civil", remote: "1", salary_min: "100000", posted_within: "7", page: "2" });
    expect(filtersToQuery(f, { page: null, discipline: null })).toEqual({ q: "pump", remote: "1", salary_min: "100000", posted_within: "7" });
    expect(filtersToQuery(DEFAULT_FILTERS)).toEqual({});
    expect(filtersToQuery(DEFAULT_FILTERS, { page: 3 })).toEqual({ page: "3" });
  });

  it("round-trips through parseJobFilters", () => {
    const f = parseJobFilters(sp("q=civil+3d&location=mombasa&type=contract&sort=salary&page=2&salary_max=400000"));
    expect(parseJobFilters(filtersToQuery(f))).toEqual(f);
  });

  it("ignores page and sort", () => {
    expect(isFiltered({ ...DEFAULT_FILTERS, sort: "salary", page: 4 })).toBe(false);
    expect(isFiltered({ ...DEFAULT_FILTERS, remote: true })).toBe(true);
    expect(isFiltered({ ...DEFAULT_FILTERS, q: "x" })).toBe(true);
  });
});
