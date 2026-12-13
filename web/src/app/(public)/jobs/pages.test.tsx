import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../../../test/next-mocks";
import { searchParamsRecord } from "@/features/jobs/filters";
import { EXPIRED_SLUG, UNVERIFIED_COMPANY } from "@/mock/fixtures/jobs";
import { jobsInStore } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import DisciplinePage, { generateMetadata as disciplineMeta } from "./discipline/[d]/page";
import LocationPage from "./location/[l]/page";
import JobsPage, { generateMetadata as listMeta } from "./page";
import GonePage, { generateMetadata as goneMeta } from "./[slug]/gone/page";
import JobPage, { generateMetadata as detailMeta } from "./[slug]/page";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() };
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useRouter: () => router }));

const LIVE_SLUG = "electrical-design-engineer-savanna-grid";

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  vi.stubEnv("SITE_URL", "https://engineers.example");
  resetStore();
});
afterEach(() => {
  vi.unstubAllEnvs();
  setMockCookies({});
});

const listProps = (query: string) => ({ searchParams: Promise.resolve(searchParamsRecord(new URLSearchParams(query))) });
const slugProps = (slug: string) => ({ params: Promise.resolve({ slug }) });
const cardTitles = (c: HTMLElement) => Array.from(c.querySelectorAll('article h3 a[href^="/jobs/"]')).map((a) => a.textContent);
const live = () => jobsInStore(getStore()).filter((j) => j.status === "live");

/** Next's notFound() throws an error whose digest names the 404 fallback. */
async function expectNotFound(p: Promise<unknown>) {
  await expect(p).rejects.toMatchObject({ digest: expect.stringContaining("404") });
}

describe("/jobs", () => {
  it("shows the first page of live jobs with a computed count", async () => {
    const { container } = render(await JobsPage(listProps("")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Engineering jobs");
    expect(screen.getByRole("status")).toHaveTextContent(`${live().length} jobs found`);
    expect(cardTitles(container)).toHaveLength(12);
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeInTheDocument();
  });

  it("filters by discipline and names the heading", async () => {
    const { container } = render(await JobsPage(listProps("discipline=civil")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Civil engineering jobs");
    const civil = live().filter((j) => j.discipline === "Civil").map((j) => j.title);
    expect(cardTitles(container).sort()).toEqual(civil.sort());
  });

  it("pagination links keep the filters", async () => {
    const { container } = render(await JobsPage(listProps("type=full-time")));
    const next = container.querySelector('a[rel="next"]')!;
    const url = new URL(next.getAttribute("href")!, "http://x");
    expect(url.pathname).toBe("/jobs");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("type")).toBe("full-time");
  });

  // Review Focus 2: every hostile query renders a normal page or the empty state, never throws.
  const HOSTILE = [
    "page=0", "page=-3", "page=abc", "page=999999", "page=" + "9".repeat(5000), "salary_min=abc", "salary_max=-1",
    "q=" + "x".repeat(600), "q=%00", "q=%F0%9F%9A%A7%20engineer", "q=%ff%fe", "q=%E0%A4", "q=%", "q=%zz%",
    "discipline=civil&discipline=software", "discipline=astrology", "page=2&page=abc", "location=%3Cscript%3E",
    "type=" + "y".repeat(2000), "sort=../../etc", "posted_within=99999999999", "remote=%00", "q=%3Cscript%3Ealert(1)%3C/script%3E",
  ];
  it.each(HOSTILE)("hostile %s renders", async (query) => {
    const { container } = render(await JobsPage(listProps(query)));
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(cardTitles(container).length > 0 || screen.queryByText("No jobs match") !== null).toBe(true);
    const meta = await listMeta(listProps(query));
    expect(typeof meta.title).toBe("string");
  });

  it("non-numeric, zero and negative page give page 1", async () => {
    for (const q of ["page=abc", "page=0", "page=-3"]) {
      const { container, unmount } = render(await JobsPage(listProps(q)));
      expect(container.querySelector('[aria-current="page"]')).toHaveTextContent("1");
      unmount();
    }
  });

  it("a huge page is clamped to the last page", async () => {
    const { container } = render(await JobsPage(listProps("page=999999")));
    const last = String(Math.ceil(live().length / 12));
    expect(container.querySelector('[aria-current="page"]')).toHaveTextContent(last);
    expect(cardTitles(container).length).toBeGreaterThan(0);
  });

  it("repeated params use the first value", async () => {
    const { container } = render(await JobsPage(listProps("discipline=software&discipline=civil")));
    const software = new Set(live().filter((j) => j.discipline === "Software").map((j) => j.title));
    expect(cardTitles(container).every((t) => software.has(t!))).toBe(true);
  });

  it("unknown filter values are ignored, not an error", async () => {
    const { container } = render(await JobsPage(listProps("discipline=astrology&location=atlantis&type=x&sort=nope")));
    expect(cardTitles(container)).toHaveLength(12);
  });

  it("a very long q is cut to 100 characters everywhere", async () => {
    const { container } = render(await JobsPage(listProps("q=" + "z".repeat(600))));
    expect(container.innerHTML).toContain("z".repeat(100));
    expect(container.innerHTML).not.toContain("z".repeat(101));
    expect(String((await listMeta(listProps("q=" + "z".repeat(600)))).title)).not.toContain("z".repeat(101));
  });

  it("HTML or script in q is escaped in the title, the input value and the empty-state text", async () => {
    const payload = "<script>alert(1)</script>";
    const props = () => listProps(new URLSearchParams({ q: payload }).toString());
    const { container } = render(await JobsPage(props()));
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).not.toContain("<script>alert");
    expect(container.innerHTML).toContain('value="&lt;script&gt;alert(1)&lt;/script&gt;"');
    expect(screen.getByText(/Nothing matches/)).toHaveTextContent(`Nothing matches “${payload}”`);
    expect(container.innerHTML).toContain("Nothing matches “&lt;script&gt;alert(1)&lt;/script&gt;”");
    // Next escapes metadata when it writes <title>; the title holds the text, not markup.
    expect((await listMeta(props())).title).toBe(`Engineering jobs matching “${payload}”`);
  });

  it("malformed percent-escapes become replacement characters, never an error", async () => {
    const { container } = render(await JobsPage(listProps("q=%ff%fe")));
    expect(container.innerHTML).toContain("��");
  });

  it("the empty state offers to clear filters", async () => {
    render(await JobsPage(listProps("q=nothing-matches-this")));
    expect(screen.getByText("No jobs match")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/jobs");
  });

  it("empty_lists scenario shows the no-jobs state", async () => {
    setMockCookies({ dev_scenario: "empty_lists" });
    const { container } = render(await JobsPage(listProps("")));
    expect(screen.getByText("No open jobs right now")).toBeInTheDocument();
    expect(cardTitles(container)).toHaveLength(0);
  });

  it("the plain list is canonical and indexable; filtered results are noindex, follow", async () => {
    const plain = await listMeta(listProps(""));
    expect(plain.alternates?.canonical).toBe("/jobs");
    expect(plain.robots).toBeUndefined();
    const filtered = await listMeta(listProps("q=pump"));
    expect(filtered.robots).toEqual({ index: false, follow: true });
    expect(filtered.alternates?.canonical).toBeUndefined();
    expect((await listMeta(listProps("discipline=civil"))).alternates?.canonical).toBe("/jobs/discipline/civil");
    expect((await listMeta(listProps("page=2"))).alternates?.canonical).toBe("/jobs?page=2");
  });
});

describe("landing pages", () => {
  it("discipline page has its own heading, intro and canonical", async () => {
    const { container } = render(await DisciplinePage({ params: Promise.resolve({ d: "electrical" }), ...listProps("") }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Electrical engineering jobs");
    expect(container).toHaveTextContent("Power systems, solar, protection");
    expect(cardTitles(container).length).toBeGreaterThan(0);
    const meta = await disciplineMeta({ params: Promise.resolve({ d: "electrical" }), ...listProps("") });
    expect(meta.alternates?.canonical).toBe("/jobs/discipline/electrical");
  });

  it("location page lists that city's live jobs", async () => {
    const { container } = render(await LocationPage({ params: Promise.resolve({ l: "mombasa" }), ...listProps("") }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Engineering jobs in Mombasa");
    const mombasa = live().filter((j) => j.location === "Mombasa").map((j) => j.title);
    expect(cardTitles(container).sort()).toEqual(mombasa.sort());
  });

  it.each([
    ["discipline", "astrology"],
    ["location", "atlantis"],
    ["location", "�"],
    ["discipline", "x".repeat(3000)],
  ])("unknown %s %s is 404", async (kind, slug) => {
    const p = kind === "discipline"
      ? DisciplinePage({ params: Promise.resolve({ d: slug }), ...listProps("") })
      : LocationPage({ params: Promise.resolve({ l: slug }), ...listProps("") });
    await expectNotFound(p);
  });
});

describe("job detail", () => {
  it("renders the job, apply card and JSON-LD", async () => {
    const { container } = render(await JobPage(slugProps(LIVE_SLUG)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Electrical Design Engineer");
    expect(container).toHaveTextContent("KES 220k – 300k");
    expect(screen.getByRole("link", { name: "Apply with your profile" })).toHaveAttribute("href", `/jobs/${LIVE_SLUG}/apply`);
    expect(screen.getByText("Verified employer")).toBeInTheDocument();
    expect(container).toHaveTextContent("ETAP");
    expect(container.querySelector('script[type="application/ld+json"]')).not.toBeNull();
  });

  it("renders canonical and report link", async () => {
    const meta = await detailMeta(slugProps(LIVE_SLUG));
    expect(meta.alternates?.canonical).toBe(`/jobs/${LIVE_SLUG}`);
    expect(meta.title).toBe("Electrical Design Engineer at Savanna Grid, Nairobi");
    expect(String(meta.description)).toMatch(/^Electrical Design Engineer at Savanna Grid, Nairobi/);
    render(await JobPage(slugProps(LIVE_SLUG)));
    expect(screen.getByRole("link", { name: "Report this listing" })).toHaveAttribute(
      "href",
      `/contact?topic=report&job=${LIVE_SLUG}`,
    );
  });

  it("shows 4 similar roles, not itself", async () => {
    render(await JobPage(slugProps(LIVE_SLUG)));
    const similar = screen.getByRole("region", { name: "Similar roles" });
    const titles = within(similar).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toHaveLength(4);
    expect(titles).not.toContain("Electrical Design Engineer");
  });

  it("unverified employer shows pending, not badge", async () => {
    const job = live().find((j) => j.company.slug === UNVERIFIED_COMPANY)!;
    render(await JobPage(slugProps(job.slug)));
    expect(screen.getByText("Verification pending")).toBeInTheDocument();
    expect(screen.queryByText("Verified employer")).toBeNull();
  });

  it("escapes a script in the title on the page and in JSON-LD", async () => {
    const job = jobsInStore(getStore()).find((j) => j.slug === LIVE_SLUG)!;
    job.title = "<script>alert('x')</script> Engineer";
    const { container } = render(await JobPage(slugProps(LIVE_SLUG)));
    expect(container.innerHTML).toContain("&lt;script&gt;alert(");
    const ld = container.querySelector('script[type="application/ld+json"]')!.innerHTML;
    expect(ld).not.toContain("</script");
    expect(ld).toContain("\\u003cscript\\u003e");
    expect(container.querySelectorAll("script")).toHaveLength(1);
  });

  it("unknown, draft and pending jobs are 404", async () => {
    const hidden = jobsInStore(getStore()).filter((j) => j.status === "draft" || j.status === "pending_review");
    for (const slug of ["no-such-role", "%ff", ...hidden.map((j) => j.slug)]) await expectNotFound(JobPage(slugProps(slug)));
    await expectNotFound(detailMeta(slugProps("no-such-role")));
  });

  it("an expired job reached without the middleware still shows the gone view", async () => {
    render(await JobPage(slugProps(EXPIRED_SLUG)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This role is closed");
    expect(screen.queryByText("Apply with your profile")).toBeNull();
  });
});

describe("gone page", () => {
  it("says the role is closed, offers similar roles and is noindex", async () => {
    const { container } = render(await GonePage(slugProps(EXPIRED_SLUG)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This role is closed");
    expect(container).toHaveTextContent("Site Engineer, Drainage");
    expect(screen.queryByText("Apply with your profile")).toBeNull();
    expect(screen.getByRole("region", { name: "Similar roles" })).toBeInTheDocument();
    expect((await goneMeta(slugProps(EXPIRED_SLUG))).robots).toEqual({ index: false, follow: true });
  });

  it("a job closed before its expiry date does not claim a future closing date", async () => {
    setMockCookies({ dev_scenario: "expired_job" });
    const { container } = render(await GonePage(slugProps("senior-structural-engineer-mara-structures")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This role is closed");
    expect(container).not.toHaveTextContent("It closed on");
  });

  it("uses the mock clock for the closing date and the posted time", async () => {
    // A frozen clock far from real time: only the mock clock makes these line up with the fixtures.
    vi.stubEnv("MOCK_NOW", "2030-01-01T12:00:00Z");
    resetStore();
    const { container, unmount } = render(await GonePage(slugProps(EXPIRED_SLUG)));
    expect(container).toHaveTextContent("It closed on 17 Dec 2029");
    unmount();
    render(await JobPage(slugProps(LIVE_SLUG)));
    expect(screen.getByText("4h ago")).toBeInTheDocument();
  });

  it("a removed job gets a plain gone page with no details", async () => {
    const { removedJobIds } = await import("@/mock/services/jobs");
    const job = jobsInStore(getStore()).find((j) => j.slug === LIVE_SLUG)!;
    removedJobIds(getStore()).add(job.id);
    const { container } = render(await GonePage(slugProps(LIVE_SLUG)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This role is no longer available");
    expect(container).not.toHaveTextContent("Electrical Design Engineer");
  });

  it("unknown and draft jobs are 404 on the gone path too", async () => {
    const draft = jobsInStore(getStore()).find((j) => j.status === "draft")!;
    await expectNotFound(GonePage(slugProps("no-such-role")));
    await expectNotFound(GonePage(slugProps(draft.slug)));
  });

  it("a live job on the gone path redirects to the job", async () => {
    await expect(GonePage(slugProps(LIVE_SLUG))).rejects.toMatchObject({
      digest: expect.stringContaining(`/jobs/${LIVE_SLUG}`),
    });
  });
});
