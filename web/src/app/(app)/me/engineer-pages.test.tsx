import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, redirectTarget, setMockCookies, setMockHeaders } from "../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../test/session";
import { withdrawAction } from "@/features/engineer/actions";
import { resetStore } from "@/mock/store";
import AlertsPage from "./alerts/page";
import ApplicationPage from "./applications/[id]/page";
import ApplicationsPage from "./applications/page";
import DashboardPage from "./page";
import SavedPage from "./saved/page";

vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), usePathname: () => "/me", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

type SP = Record<string, string>;
const search = (q: SP = {}) => ({ searchParams: Promise.resolve(q) });
const detail = (id: string, q: SP = {}) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve(q) });

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer", scenario?: string) {
  const jar = (await sessionCookieFor(account)).jar;
  setMockCookies(scenario ? { ...jar, dev_scenario: scenario } : jar);
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "x-ec-path": "/me/applications" });
});
afterEach(() => vi.unstubAllEnvs());

describe("engineer pages forbidden for employer (middleware bypassed)", () => {
  it("each page sends visitors to login and other roles to 403", async () => {
    const pages = [() => DashboardPage(), () => ApplicationsPage(search()), () => ApplicationPage(detail("a-seed-roads")), () => SavedPage(search()), () => AlertsPage(search())];
    for (const fn of pages) {
      setMockCookies({});
      expect(await redirectTarget(fn)).toBe("/login?next=%2Fme%2Fapplications");
      for (const account of ["employer_owner", "employer_viewer", "admin"] as const) {
        await signIn(account);
        expect(await redirectTarget(fn)).toBe("/forbidden");
      }
    }
  });
});

describe("/me (E01)", () => {
  it("dashboard shows completeness, matches, interviews, messages", async () => {
    await signIn();
    render(await DashboardPage());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Dashboard");
    expect(screen.getByRole("meter", { name: /Profile strength/ })).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByRole("link", { name: "View your profile" })).toHaveAttribute("href", "/me/profile");
    const matches = screen.getByRole("region", { name: "New jobs for you" });
    expect(within(matches).getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(within(matches).getAllByText(/^Matches your profile: Civil role/).length).toBeGreaterThan(0);
    const apps = screen.getByRole("region", { name: "Your applications" });
    expect(within(apps).getByRole("link", { name: /1\s*Interview/ })).toHaveAttribute("href", "/me/applications?status=interview");
    expect(within(apps).getByRole("link", { name: /1\s*Rejected/ })).toBeInTheDocument();
    expect(within(apps).queryByRole("link", { name: /Hired/ })).toBeNull();
    const interviews = screen.getByRole("region", { name: "Upcoming interviews" });
    expect(within(interviews).getByText(/10:00$/)).toBeInTheDocument();
    expect(within(interviews).getByRole("link", { name: "Geotechnical Engineer" })).toHaveAttribute("href", "/me/applications/a-seed-geotech");
    const messages = screen.getByRole("region", { name: "Unread messages" });
    expect(within(messages).getByRole("link", { name: /Kilele Construction/ })).toHaveAttribute("href", "/me/messages/t-seed-geotech");
    expect(within(messages).getByRole("link", { name: /Mara Structures/ })).toBeInTheDocument();
  });

  it("a low profile links to the first missing step", async () => {
    await signIn("engineer", "profile_low");
    render(await DashboardPage());
    expect(screen.getByRole("link", { name: "Finish your profile" })).toHaveAttribute("href", "/me/profile/education");
  });
});

describe("/me/applications (E04)", () => {
  it("lists the engineer's applications with a status filter and withdraw only for open ones", async () => {
    await signIn();
    render(await ApplicationsPage(search()));
    expect(screen.getByRole("navigation", { name: "Filter by status" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("5 applications")).toBeInTheDocument();
    expect(screen.queryByText(/Highway Design Engineer/)).toBeNull(); // Amina's
    const withdraws = screen.getAllByRole("link", { name: "Withdraw" });
    expect(withdraws).toHaveLength(4); // not the rejected one
    expect(withdraws[0]).toHaveAttribute("href", expect.stringMatching(/^\/me\/applications\/a-seed-[a-z]+\?confirm=withdraw$/));
  });

  it("filters by status; a hostile status shows all", async () => {
    await signIn();
    render(await ApplicationsPage(search({ status: "rejected" })));
    expect(screen.getByText("1 application")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Rejected" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Withdraw" })).toBeNull();
    render(await ApplicationsPage(search({ status: "<script>", page: "-3" })));
    expect(screen.getByText("5 applications")).toBeInTheDocument();
  });
});

describe("/me/applications/[id] (E05)", () => {
  it("other users application is 404, as are unknown and malformed ids", async () => {
    await signIn();
    for (const id of ["a-seed-amina", "no-such", "..%2Fx", "x".repeat(65)]) expect(await isNotFound(() => ApplicationPage(detail(id))), id).toBe(true);
  });

  it("shows the timeline, job, interview, messages and what was sent (as text)", async () => {
    await signIn();
    render(await ApplicationPage(detail("a-seed-geotech")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Geotechnical Engineer");
    const timeline = within(screen.getByRole("region", { name: "Progress" })).getAllByRole("listitem");
    expect(timeline.map((li) => li.querySelector("p")!.textContent)).toEqual(["Submitted", "Viewed", "Shortlisted", "Interview"]);
    expect(within(screen.getByRole("region", { name: "Interview" })).getByText(/In person · Kilele Construction office/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Messages" })).getByRole("link")).toHaveAttribute("href", "/me/messages/t-seed-geotech");
    expect(screen.getByText(/I have designed pad and raft foundations/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Withdraw application" })).toHaveAttribute("href", "/me/applications/a-seed-geotech?confirm=withdraw");
  });

  it("withdraw asks first (no JavaScript needed): the confirm state has the form and a way back", async () => {
    await signIn();
    render(await ApplicationPage(detail("a-seed-roads", { confirm: "withdraw" })));
    expect(screen.getByText(/Withdraw your application for Site Engineer, Roads at Kilele Construction\?/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, withdraw" }).closest("form")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Keep my application" })).toHaveAttribute("href", "/me/applications/a-seed-roads");
  });

  it("withdraw sets withdrawn and hides withdraw button", async () => {
    await signIn();
    setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/me/applications/a-seed-roads?confirm=withdraw" });
    expect(await redirectTarget(() => withdrawAction("a-seed-roads"))).toBe("/me/applications/a-seed-roads?done=withdrawn");
    render(await ApplicationPage(detail("a-seed-roads", { done: "withdrawn", confirm: "withdraw" })));
    expect(screen.getByRole("status")).toHaveTextContent("Your application is withdrawn.");
    expect(screen.getAllByText("Withdrawn").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Withdraw application" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Yes, withdraw" })).toBeNull();
  });

  it("a final application explains it cannot be withdrawn", async () => {
    await signIn();
    render(await ApplicationPage(detail("a-seed-network", { done: "final", confirm: "withdraw" })));
    expect(screen.getByRole("status")).toHaveTextContent("This application is rejected and can no longer be withdrawn.");
    expect(screen.queryByRole("button", { name: "Yes, withdraw" })).toBeNull();
  });
});

describe("/me/saved (E06)", () => {
  it("saved list shows expired marker and a Remove button per job", async () => {
    await signIn();
    render(await SavedPage(search({ done: "removed" })));
    expect(screen.getByRole("status")).toHaveTextContent("Removed from your saved jobs.");
    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(3);
    const expired = cards.find((c) => within(c).queryByText("Site Engineer, Drainage"))!;
    expect(within(expired).getByText("Expired")).toBeInTheDocument();
    expect(screen.getAllByText("Expired")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Remove Site Engineer, Drainage from saved jobs" })).toBeInTheDocument();
  });
});

describe("/me/alerts (E07)", () => {
  it("lists the engineer's alerts with pause/resume and delete", async () => {
    await signIn();
    render(await AlertsPage(search()));
    expect(screen.getByText("2 of 20 alerts")).toBeInTheDocument();
    expect(screen.getByText("Civil engineering jobs in Nairobi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause alert: Civil engineering jobs in Nairobi" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Resume alert: Engineering jobs matching “structural”/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete alert: Civil engineering jobs in Nairobi" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Your alerts" })).queryByText(/software/i)).toBeNull(); // Amina's alert
  });

  it("alert create prefilled from search filters (re-parsed, hostile values dropped)", async () => {
    await signIn();
    const from = new URLSearchParams({ q: "bridge <script>", discipline: "civil", location: "mombasa", type: "nope", salary_min: "100000", remote: "1", page: "4" }).toString();
    render(await AlertsPage(search({ from })));
    expect(screen.getByLabelText(/Keywords/)).toHaveValue("bridge <script>");
    expect(screen.getByLabelText("Discipline")).toHaveValue("civil");
    expect(screen.getByLabelText("Location")).toHaveValue("mombasa");
    expect(screen.getByLabelText("Job type")).toHaveValue("");
    expect(screen.getByLabelText("Monthly salary")).toHaveValue("100000");
    expect(screen.getByLabelText("Remote jobs only")).toBeChecked();
    expect(screen.getByRole("radio", { name: "Daily" })).toBeChecked();
    expect(document.querySelector('input[name="page"]')).toBeNull();
  });

  it("an over-long or repeated from is ignored", async () => {
    await signIn();
    render(await AlertsPage({ searchParams: Promise.resolve({ from: `q=${"a".repeat(2000)}` }) }));
    expect(screen.getByLabelText(/Keywords/)).toHaveValue("");
  });
});

describe("empty_lists scenario shows empty states with actions", () => {
  it("dashboard, applications, saved and alerts", async () => {
    await signIn("engineer", "empty_lists");
    render(await DashboardPage());
    expect(screen.getByRole("heading", { name: "No new matches yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse jobs" })).toHaveAttribute("href", "/jobs");
    expect(screen.getByRole("heading", { name: "No applications yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find a job" })).toHaveAttribute("href", "/jobs");
    expect(screen.getByText(/No interviews booked/)).toBeInTheDocument();
    expect(screen.getByText("You are all caught up.")).toBeInTheDocument();
    cleanup();

    render(await ApplicationsPage(search()));
    expect(screen.getByRole("heading", { name: "No applications yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find a job" })).toHaveAttribute("href", "/jobs");
    cleanup();

    render(await SavedPage(search()));
    expect(screen.getByRole("heading", { name: "No saved jobs" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse jobs" })).toHaveAttribute("href", "/jobs");
    cleanup();

    render(await AlertsPage(search()));
    expect(screen.getByRole("heading", { name: "No alerts yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search jobs" })).toHaveAttribute("href", "/jobs");
    expect(screen.getByRole("button", { name: "Create alert" })).toBeInTheDocument();
  });
});
