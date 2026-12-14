import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, setMockCookies } from "../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../test/session";
import { EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { MockEmployerService } from "@/mock/services/employers";
import { jobsInStore } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import CompanyPage, { generateMetadata as companyMeta } from "./[slug]/page";
import DirectoryPage, { generateMetadata as directoryMeta } from "./page";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() };
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useRouter: () => router }));

const dirProps = (q: Record<string, string | string[]>) => ({ searchParams: Promise.resolve(q) });
const slugProps = (slug: string) => ({ params: Promise.resolve({ slug }) });
const companyLinks = (c: HTMLElement) => Array.from(c.querySelectorAll('a[href^="/companies/"]')).map((a) => a.getAttribute("href"));

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  vi.stubEnv("SITE_URL", "https://engineers.example");
  resetStore();
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("/companies", () => {
  it("lists every employer with a search box", async () => {
    const { container } = render(await DirectoryPage(dirProps({})));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Employers");
    expect(screen.getByRole("searchbox", { name: /Search employers/ })).toBeInTheDocument();
    expect(companyLinks(container)).toContain("/companies/mara-structures");
    expect(companyLinks(container)).toHaveLength(8);
  });

  it("searches, keeping the query in the box", async () => {
    const { container } = render(await DirectoryPage(dirProps({ q: "rail" })));
    expect(companyLinks(container)).toEqual(["/companies/tembo-rail"]);
    expect(screen.getByRole("searchbox")).toHaveValue("rail");
  });

  it("shows an empty state when nothing matches", async () => {
    render(await DirectoryPage(dirProps({ q: "zzzz" })));
    expect(screen.getByText("No employers match")).toBeInTheDocument();
  });

  const HOSTILE: Record<string, string | string[]>[] = [
    { page: "0" }, { page: "-3" }, { page: "abc" }, { page: "999999" }, { page: "9".repeat(5000) },
    { q: "x".repeat(600) }, { q: "\u0000" }, { q: "<script>alert(1)</script>" }, { q: ["a", "b"] }, { q: "🚧" },
  ];
  it.each(HOSTILE)("hostile %j renders", async (q) => {
    const { container } = render(await DirectoryPage(dirProps(q)));
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(typeof (await directoryMeta(dirProps(q))).title).toBe("string");
  });

  it("a search is noindex; the plain list is canonical", async () => {
    expect((await directoryMeta(dirProps({}))).alternates?.canonical).toBe("/companies");
    expect((await directoryMeta(dirProps({ q: "mara" }))).robots).toMatchObject({ index: false });
  });
});

describe("/companies/[slug]", () => {
  it("shows the employer, its verified status and its live roles only", async () => {
    const { container } = render(await CompanyPage(slugProps("kilele-construction")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Kilele Construction");
    expect(screen.getByText("Verified employer")).toBeInTheDocument();
    const jobLinks = Array.from(container.querySelectorAll('article h3 a[href^="/jobs/"]')).map((a) => a.getAttribute("href"));
    const live = jobsInStore(getStore()).filter((j) => j.company.slug === "kilele-construction" && j.status === "live");
    expect(jobLinks.sort()).toEqual(live.map((j) => `/jobs/${j.slug}`).sort());
    expect(jobLinks).not.toContain(`/jobs/${EXPIRED_SLUG}`);
  });

  it("an unverified employer says verification is pending", async () => {
    render(await CompanyPage(slugProps("maji-works")));
    expect(screen.getByText("Verification pending")).toBeInTheDocument();
  });

  it("links the website only when it is http(s)", async () => {
    render(await CompanyPage(slugProps("mara-structures")));
    const site = screen.getByRole("link", { name: /Website/ });
    expect(site.getAttribute("href")).toMatch(/^https:\/\//);
    expect(site.getAttribute("rel")).toContain("nofollow");
  });

  it("an employer with no live jobs shows an empty state", async () => {
    for (const j of jobsInStore(getStore())) if (j.company.slug === "pwani-marine") j.status = "closed";
    render(await CompanyPage(slugProps("pwani-marine")));
    expect(screen.getByText("No open roles right now")).toBeInTheDocument();
  });

  it("hearts reflect the signed-in engineer's saved jobs", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    render(await CompanyPage(slugProps("savanna-grid")));
    const pressed = screen.getAllByRole("button", { name: /^Save / }).filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(pressed.length).toBeGreaterThan(0);
  });

  it.each([
    ["a string", "oops"],
    ["missing fields", { slug: "mara-structures" }],
    ["wrong types", { id: 1, slug: "x", name: null, industry: "", size: "", website: null, logo: null, about: "", verified: "yes", openJobs: "3" }],
    ["an array", []],
  ])("a malformed company response (%s) is 404, not a crash", async (_label, bad) => {
    const spy = vi.spyOn(MockEmployerService.prototype, "getPublic").mockResolvedValue(bad as never);
    try {
      expect(await isNotFound(() => CompanyPage(slugProps("mara-structures")))).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it("unknown employer is 404", async () => {
    expect(await isNotFound(() => CompanyPage(slugProps("no-such-company")))).toBe(true);
    expect(await isNotFound(() => companyMeta(slugProps("no-such-company")))).toBe(true);
  });

  it("has a title, description and canonical", async () => {
    const meta = await companyMeta(slugProps("mara-structures"));
    expect(meta.title).toContain("Mara Structures");
    expect(meta.alternates?.canonical).toBe("/companies/mara-structures");
  });
});
