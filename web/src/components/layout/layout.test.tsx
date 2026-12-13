import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/contracts/auth";
import { AdminShell } from "./AdminShell";
import { AppShell } from "./AppShell";
import { AuthShell } from "./AuthShell";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { adminNav, employerNav, engineerNav } from "./nav";
import { PublicShell } from "./PublicShell";

function user(over: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: "u1",
    name: "Wanjiru Kamau",
    initials: "WK",
    avatarUrl: null,
    role: "engineer",
    emailVerified: true,
    phoneVerified: true,
    company: null,
    companyRole: null,
    plan: "free",
    permissions: [],
    unreadNotifications: 3,
    unreadMessages: 2,
    ...over,
  };
}

const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe("nav", () => {
  it("adminNav lists only permitted sections and none for null", () => {
    expect(adminNav(null)).toEqual([]);
    expect(labels(adminNav(user({ role: "admin", permissions: ["verify", "audit"] })))).toEqual([
      "Dashboard",
      "Verification",
      "Audit log",
    ]);
  });

  it("adminNav fails closed for a non-admin or an admin with no permissions", () => {
    expect(adminNav(user({ role: "engineer", permissions: ["verify"] }))).toEqual([]);
    expect(adminNav(user({ role: "admin", permissions: [] }))).toEqual([]);
  });

  it("employerNav hides team for viewer", () => {
    const company = { id: "c1", name: "Savanna Grid", verified: true, plan: "growth", capabilities: [] };
    const viewer = labels(employerNav(user({ role: "employer", company, companyRole: "viewer" })));
    expect(viewer).not.toContain("Team");
    expect(labels(employerNav(user({ role: "employer", company, companyRole: "recruiter" })))).not.toContain("Team");
    expect(labels(employerNav(user({ role: "employer", company, companyRole: "owner" })))).toContain("Team");
  });

  it("engineerNav carries the unread message count and settings defaults to account", () => {
    const items = engineerNav(user());
    expect(items.find((i) => i.label === "Messages")?.count).toBe(2);
    expect(items.find((i) => i.label === "Settings")?.href).toBe("/me/settings/account");
  });
});

describe("Footer", () => {
  it("links are at least 44px tall", () => {
    render(<Footer />);
    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThanOrEqual(9);
    for (const a of links) expect(a).toHaveClass("min-h-11", "min-w-11");
  });

  it("Verification goes to help and For employers to pricing", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Verification" })).toHaveAttribute("href", "/help");
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute("href", "/pricing");
  });
});

describe("Header", () => {
  it("shows the main nav from md (720px) up, so tablets have navigation", () => {
    render(<Header user={null} />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav).toHaveClass("md:flex");
    expect(nav.className).not.toMatch(/\blg:flex\b/);
    expect(within(nav).getByRole("link", { name: "For employers" })).toHaveAttribute("href", "/pricing");
    expect(screen.getByRole("link", { name: "Log in" })).toHaveClass("min-h-11");
  });

  it("signed in: one account button with a single accessible name", () => {
    render(<Header user={user()} />);
    const btn = screen.getByRole("button", { name: "Account menu" });
    expect(btn).toHaveAccessibleName("Account menu");
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
  });
});

describe("PublicShell", () => {
  it("has a main landmark for the skip link and a bottom tab bar hidden from md up", () => {
    const { container } = render(
      <PublicShell user={null}>
        <h1>Hello</h1>
      </PublicShell>,
    );
    expect(container.querySelector("main#main")).not.toBeNull();
    expect(screen.getByRole("navigation", { name: "Quick links" })).toHaveClass("md:hidden");
  });
});

describe("AuthShell", () => {
  it("Back link is a 44px target", () => {
    render(
      <AuthShell>
        <h1>Log in</h1>
      </AuthShell>,
    );
    expect(screen.getByRole("link", { name: "Back to Engineers Co" })).toHaveClass("min-h-11");
  });
});

describe("AppShell", () => {
  it("has a non-empty h1 slot", () => {
    render(
      <AppShell user={user()} nav={engineerNav(user())} title="Dashboard">
        <p>body</p>
      </AppShell>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Dashboard");
  });

  it("refuses an empty title", () => {
    expect(() =>
      render(
        <AppShell user={user()} nav={[]} title="  ">
          <p>body</p>
        </AppShell>,
      ),
    ).toThrow(/title/);
  });

  it("keeps navigation below lg through the bottom tabs, with More for the rest", () => {
    render(
      <AppShell user={user()} nav={engineerNav(user())} title="Dashboard">
        <p>body</p>
      </AppShell>,
    );
    const tabs = screen.getByRole("navigation", { name: "Quick links" });
    expect(tabs).toHaveClass("lg:hidden");
    expect(within(tabs).getByRole("button", { name: "More" })).toBeInTheDocument();
  });
});

describe("AdminShell", () => {
  it("shows the environment strip and only permitted sections", () => {
    render(
      <AdminShell user={user({ role: "admin", permissions: ["moderate"] })} title="Moderation">
        <p>body</p>
      </AdminShell>,
    );
    expect(screen.getByRole("note", { name: "Environment" })).toBeInTheDocument();
    const side = screen.getByRole("navigation", { name: "Account" });
    expect(within(side).getByRole("link", { name: "Moderation" })).toBeInTheDocument();
    expect(within(side).queryByRole("link", { name: "Users" })).toBeNull();
  });
});

describe("AppShell skip target", () => {
  it("puts the h1 inside main#main so the skip link lands on the title", () => {
    const { container } = render(
      <AppShell user={user()} nav={engineerNav(user())} title="Dashboard">
        <p>body</p>
      </AppShell>,
    );
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent("Dashboard");
    expect(container.querySelector("main#main")!.contains(h1)).toBe(true);
  });
});

describe("AdminShell environment label follows the services mode", () => {
  afterEach(() => vi.unstubAllEnvs());
  const admin = () => user({ role: "admin", permissions: ["verify"] });
  const strip = () => screen.getByRole("note", { name: "Environment" });

  it("plain development (MOCK unset) is Mock data", () => {
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "development");
    render(<AdminShell user={admin()} title="Admin">x</AdminShell>);
    expect(strip()).toHaveTextContent("Mock data");
  });

  it("production without MOCK is Live", () => {
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "production");
    render(<AdminShell user={admin()} title="Admin">x</AdminShell>);
    expect(strip()).toHaveTextContent("Live");
  });

  it("SERVICES=http wins over MOCK=1: Live", () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("MOCK", "1");
    render(<AdminShell user={admin()} title="Admin">x</AdminShell>);
    expect(strip()).toHaveTextContent("Live");
    expect(strip()).not.toHaveTextContent("Mock data");
  });
});
