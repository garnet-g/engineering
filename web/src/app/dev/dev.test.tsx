import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieSets, isNotFound, mockCookies, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sealSession, sessionCookieFor } from "../../../test/session";
import { getCurrentUser } from "@/lib/auth/current-user";
import { readSession } from "@/lib/auth/session";
import { SCENARIO_FLAGS } from "@/mock/scenarios";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type AccountKey } from "@/mock/fixtures/users";
import { usersInStore } from "@/mock/services/auth";
import { getStore, resetStore } from "@/mock/store";
import { resetStoreAction, setScenariosAction, switchAccountAction } from "./actions";
import DevPage from "./page";

const form = (entries: [string, string][]) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
};

async function switchTo(account: string) {
  return redirectTarget(() => switchAccountAction(form([["account", account]])));
}

function notMock() {
  vi.stubEnv("SERVICES", "");
  vi.stubEnv("MOCK", "");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  vi.stubEnv("API_BASE_URL", "https://api.example.test");
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000" });
});
afterEach(() => vi.unstubAllEnvs());

describe("/dev page", () => {
  it("lists every demo account, its email, the scenarios and the demo password", async () => {
    render(await DevPage());
    expect(screen.getByRole("heading", { level: 1, name: /dev tools/i })).toBeInTheDocument();
    for (const [key, a] of Object.entries(DEMO_ACCOUNTS)) {
      expect(document.querySelector(`button[name="account"][value="${key}"]`)).not.toBeNull();
      expect(screen.getByText(a.email)).toBeInTheDocument();
    }
    for (const flag of SCENARIO_FLAGS) expect(document.querySelector(`input[name="flag"][value="${flag}"]`)).not.toBeNull();
    expect(screen.getByText(DEMO_PASSWORD)).toBeInTheDocument();
  });

  it("marks active scenarios and the current account", async () => {
    setMockCookies({ ...(await sessionCookieFor("employer_viewer")).jar, dev_scenario: "profile_low,server_error" });
    render(await DevPage());
    expect(document.querySelector('input[value="profile_low"]')).toBeChecked();
    expect(document.querySelector('input[value="server_error"]')).toBeChecked();
    expect(document.querySelector('input[value="twofa"]')).not.toBeChecked();
    const current = document.querySelector('button[name="account"][value="employer_viewer"]')!;
    expect(current).toHaveAttribute("aria-current", "true");
  });

  it("still renders under the server_error scenario", async () => {
    setMockCookies({ ...(await sessionCookieFor("engineer")).jar, dev_scenario: "server_error" });
    render(await DevPage());
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("role-based nav: engineer and employer shells differ", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    const { unmount } = render(await DevPage());
    const nav = () => screen.getAllByRole("navigation").map((n) => n.textContent ?? "").join(" ");
    expect(nav()).toContain("Alerts");
    expect(nav()).not.toContain("Candidates");
    unmount();
    setMockCookies((await sessionCookieFor("employer_owner")).jar);
    render(await DevPage());
    expect(nav()).toContain("Candidates");
    expect(nav()).not.toContain("Alerts");
  });

  it("404 without MOCK", async () => {
    notMock();
    expect(await isNotFound(() => DevPage())).toBe(true);
  });
});

describe("switchAccountAction", () => {
  it.each(Object.keys(DEMO_ACCOUNTS) as AccountKey[])("signs in as %s and returns to /dev", async (key) => {
    expect(await switchTo(key)).toBe("/dev");
    const user = await getCurrentUser();
    expect(user?.id).toBe(DEMO_ACCOUNTS[key].user.id);
    expect(user?.role).toBe(DEMO_ACCOUNTS[key].user.role);
    expect(user?.companyRole).toBe(DEMO_ACCOUNTS[key].user.companyRole);
  });

  it("rotates the session: nothing planted carries over", async () => {
    setMockCookies({ ec_session: await sealSession({ sid: "planted", csrf: "planted", planted: "x" } as never) });
    await switchTo("engineer");
    const s = (await readSession(mockCookies().ec_session)) as Record<string, unknown>;
    expect(s.sid).not.toBe("planted");
    expect(s.csrf).not.toBe("planted");
    expect(s).not.toHaveProperty("planted");
    expect(s.userId).toBe(DEMO_ACCOUNTS.engineer.user.id);
  });

  it("anonymous signs out", async () => {
    await switchTo("engineer");
    expect(await switchTo("anonymous")).toBe("/dev");
    expect(await getCurrentUser()).toBeNull();
  });

  it.each(["root", "", "__proto__", "constructor", "toString"])("rejects unknown account %j and changes nothing", async (key) => {
    await switchTo("engineer");
    const before = mockCookies().ec_session;
    await expect(switchAccountAction(form([["account", key]]))).rejects.toThrow(/unknown account/i);
    expect(mockCookies().ec_session).toBe(before);
  });

  it("refuses a demo account wiped from the store", async () => {
    usersInStore(getStore()).delete(DEMO_ACCOUNTS.admin.user.id);
    await expect(switchAccountAction(form([["account", "admin"]]))).rejects.toThrow(/reset/i);
  });

  it("does not exist outside mock mode", async () => {
    notMock();
    expect(await isNotFound(() => switchAccountAction(form([["account", "admin"]])))).toBe(true);
    expect(mockCookies()).not.toHaveProperty("ec_session");
  });
});

describe("setScenariosAction", () => {
  it("sets an HttpOnly Lax cookie with known flags only", async () => {
    expect(await redirectTarget(() => setScenariosAction(form([["flag", "email_unverified"], ["flag", "empty_lists"], ["flag", "bogus"], ["flag", "<script>"]])))).toBe("/dev");
    expect(mockCookies().dev_scenario).toBe("email_unverified,empty_lists");
    const set = cookieSets().find((c) => c.name === "dev_scenario")!;
    expect(set.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("clears the cookie when no flags are ticked", async () => {
    await redirectTarget(() => setScenariosAction(form([["flag", "twofa"]])));
    await redirectTarget(() => setScenariosAction(form([])));
    expect(mockCookies()).not.toHaveProperty("dev_scenario");
  });

  it("the email_unverified scenario changes the current user", async () => {
    setMockCookies({ ...(await sessionCookieFor("engineer")).jar, dev_scenario: "email_unverified,phone_unverified" });
    const user = await getCurrentUser();
    expect(user?.emailVerified).toBe(false);
    expect(user?.phoneVerified).toBe(false);
  });

  it("does not exist outside mock mode", async () => {
    notMock();
    expect(await isNotFound(() => setScenariosAction(form([["flag", "server_error"]])))).toBe(true);
    expect(mockCookies()).not.toHaveProperty("dev_scenario");
  });
});

describe("resetStoreAction", () => {
  it("restores the fixtures", async () => {
    usersInStore(getStore()).clear();
    expect(await redirectTarget(() => resetStoreAction())).toBe("/dev");
    expect(usersInStore(getStore()).has(DEMO_ACCOUNTS.engineer.user.id)).toBe(true);
  });

  it("does not exist outside mock mode", async () => {
    usersInStore(getStore()).clear();
    notMock();
    expect(await isNotFound(() => resetStoreAction())).toBe(true);
    expect(usersInStore(getStore()).size).toBe(0);
  });
});

describe("demo page header", () => {
  it("the account menu reflects each account", async () => {
    for (const key of Object.keys(DEMO_ACCOUNTS) as AccountKey[]) {
      setMockCookies((await sessionCookieFor(key)).jar);
      const { unmount } = render(await DevPage());
      const user = DEMO_ACCOUNTS[key].user;
      const menus = screen.getAllByRole("button", { name: "Account menu" });
      expect(menus.length).toBeGreaterThan(0);
      for (const m of menus) expect(within(m).getByText(user.initials)).toBeTruthy();
      expect(document.body.textContent).toContain(`Signed in as ${user.name} (`);
      unmount();
    }
  });
});
