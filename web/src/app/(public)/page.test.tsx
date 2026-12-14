import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { MockJobService, jobsInStore } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import Home, { metadata } from "./page";

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  setMockCookies({});
});

const live = () => jobsInStore(getStore()).filter((j) => j.status === "live");
const section = (name: string) => screen.getByRole("region", { name });

describe("home", () => {
  it("renders hero search form posting to /jobs", async () => {
    render(await Home({}));
    const input = screen.getByLabelText(/what/i);
    expect(input).toHaveAttribute("name", "q");
    expect(input).toHaveAttribute("maxlength", "100");
    const form = input.closest("form")!;
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/jobs");
    expect(within(form).getByLabelText(/where/i).tagName).toBe("SELECT");
    expect(within(form).getByLabelText(/where/i)).toHaveAttribute("name", "location");
  });

  it("has a title and description", () => {
    expect(metadata.title).toBeTruthy();
    expect(metadata.alternates?.canonical).toBe("/");
  });

  it("has no gradient text or announcement pill", async () => {
    const { container } = render(await Home({}));
    expect(container.querySelector('[class*="bg-clip-text"]')).toBeNull();
    expect(screen.queryByText(/^new$/i)).toBeNull();
  });

  it("is page content only: the shell (header, main, footer) comes from the (public) layout", async () => {
    const { container } = render(await Home({}));
    expect(container.querySelector("header, footer, main")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Engineering jobs/);
  });

  it("links disciplines through the route table", async () => {
    render(await Home({}));
    const nav = screen.getByRole("navigation", { name: "Disciplines" });
    expect(within(nav).getByRole("link", { name: "Civil" })).toHaveAttribute("href", "/jobs/discipline/civil");
  });

  it("shows the 8 latest live jobs", async () => {
    render(await Home({}));
    expect(within(section("Latest jobs")).getAllByRole("article")).toHaveLength(8);
  });

  it("marks the signed-in engineer's saved jobs in Latest jobs", async () => {
    const first = (await new MockJobService({ flags: new Set(), now: () => new Date() }).latest(8, "u-eng-wanjiru")).find((j) => !j.saved)!;
    await new MockJobService({ flags: new Set(), now: () => new Date() }).toggleSaved("u-eng-wanjiru", first.id);
    setMockCookies((await sessionCookieFor("engineer")).jar);
    render(await Home({}));
    const pressed = within(section("Latest jobs")).getAllByRole("button", { pressed: true });
    expect(pressed.map((b) => b.getAttribute("aria-labelledby"))).toContainEqual(expect.stringContaining(`job-${first.id}-title`));
  });

  it("places link to location pages with counts from the data", async () => {
    render(await Home({}));
    const nairobi = live().filter((j) => j.location === "Nairobi").length;
    const link = within(section("Where the work is")).getByRole("link", { name: new RegExp(`^Nairobi ${nairobi} jobs`) });
    expect(link).toHaveAttribute("href", "/jobs/location/nairobi");
  });

  it("home numbers come from fixtures", async () => {
    vi.spyOn(MockJobService.prototype, "cityCounts").mockResolvedValue([{ city: "Nairobi", slug: "nairobi", count: 7 }]);
    render(await Home({}));
    const places = section("Where the work is");
    expect(within(places).getByRole("link", { name: "Nairobi 7 jobs" })).toBeInTheDocument();
    expect(within(places).queryByText(/Mombasa/)).toBeNull();
    expect(within(places).getAllByRole("link")).toHaveLength(2); // Nairobi plus "All locations"
  });

  it("hiring now lists employers from the data", async () => {
    render(await Home({}));
    const hiring = section("Hiring now");
    const names = within(hiring).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(names).toHaveLength(6);
    expect(names).toContain("Savanna Grid");
  });

  it("browse by discipline counts live jobs per discipline", async () => {
    render(await Home({}));
    const disc = section("Browse by discipline");
    const civil = live().filter((j) => j.discipline === "Civil").length;
    expect(within(disc).getByText(`${civil} jobs`)).toBeInTheDocument();
  });

  it("empty_lists scenario shows an empty state, not invented numbers", async () => {
    setMockCookies({ dev_scenario: "empty_lists" });
    vi.spyOn(MockJobService.prototype, "cityCounts").mockResolvedValue([]);
    vi.spyOn(MockJobService.prototype, "latest").mockResolvedValue([]);
    vi.spyOn(MockJobService.prototype, "hiringCompanies").mockResolvedValue([]);
    render(await Home({}));
    expect(screen.getByText("No open jobs right now")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Where the work is" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Hiring now" })).toBeNull();
  });

  it("escapes a script in a job title", async () => {
    const job = live().sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt))[0]!;
    job.title = "<script>alert('x')</script> Engineer";
    const { container } = render(await Home({}));
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).toContain("&lt;script&gt;alert(");
  });
});

describe("home accessibility", () => {
  it("keeps a visible focus indicator on the search fields", async () => {
    render(await Home({}));
    const input = screen.getByLabelText(/what/i);
    expect(input.className).not.toContain("focus:outline-none");
    expect(input.closest("label")).toHaveClass("focus-within:outline");
  });
});

describe("home after logout (A11)", () => {
  beforeEach(() => setMockCookies({}));

  it("signed_out=1 shows a confirmation to a signed-out visitor", async () => {
    render(await Home({ searchParams: Promise.resolve({ signed_out: "1" }) }));
    expect(screen.getByRole("status")).toHaveTextContent("You have logged out.");
  });

  it("no confirmation without the flag", async () => {
    render(await Home({ searchParams: Promise.resolve({}) }));
    expect(screen.queryByText("You have logged out.")).toBeNull();
  });
});
