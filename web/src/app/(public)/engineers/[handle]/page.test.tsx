import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, setMockCookies } from "../../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../../test/session";
import { EMPLOYERS_HANDLE, HIDDEN_HANDLE, OPEN_HANDLE, OWN_HANDLE } from "@/mock/fixtures/profiles";
import { profilesInStore } from "@/mock/services/profiles";
import { getStore, resetStore } from "@/mock/store";
import ProfilePage, { generateMetadata } from "./page";

const props = (handle: string) => ({ params: Promise.resolve({ handle }) });
const stored = (h: string) => profilesInStore(getStore()).get(h)!;

async function signIn(account: Parameters<typeof sessionCookieFor>[0]) {
  setMockCookies((await sessionCookieFor(account)).jar);
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  vi.stubEnv("SITE_URL", "https://engineers.example");
  resetStore();
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("/engineers/[handle]", () => {
  it("renders a public profile for anyone", async () => {
    render(await ProfilePage(props(OPEN_HANDLE)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(stored(OPEN_HANDLE).name);
    expect(screen.getByRole("heading", { name: "Experience" })).toBeInTheDocument();
  });

  it("hidden contact fields absent from rendered HTML", async () => {
    const own = stored(OWN_HANDLE);
    expect(own.privacy.showEmail).toBe(false);
    for (const account of [null, "employer_owner", "engineer"] as const) {
      setMockCookies({});
      if (account) await signIn(account);
      const { container, unmount } = render(await ProfilePage(props(OWN_HANDLE)));
      const html = container.innerHTML;
      expect(html).not.toContain(own.email);
      expect(html).not.toContain(own.phone);
      expect(html).not.toContain("mailto:");
      expect(html).not.toContain("tel:");
      // Absent, not blank: no empty contact block either.
      expect(screen.queryByRole("heading", { name: "Contact details" })).toBeNull();
      expect(screen.queryByText("Expected salary")).toBeNull();
      unmount();
    }
  });

  it("shows contact details the engineer chose to show", async () => {
    const open = stored(OPEN_HANDLE);
    const { container } = render(await ProfilePage(props(OPEN_HANDLE)));
    expect(container.querySelector(`a[href="mailto:${open.email}"]`)).not.toBeNull();
    expect(screen.getByText("Expected salary")).toBeInTheDocument();
  });

  it("is 404, never 403, for a profile the viewer may not see", async () => {
    expect(await isNotFound(() => ProfilePage(props(HIDDEN_HANDLE)))).toBe(true);
    expect(await isNotFound(() => ProfilePage(props(EMPLOYERS_HANDLE)))).toBe(true);
    expect(await isNotFound(() => ProfilePage(props("no-such-engineer")))).toBe(true);
    await signIn("engineer");
    expect(await isNotFound(() => ProfilePage(props(EMPLOYERS_HANDLE)))).toBe(true);
    // Metadata says nothing about a profile it cannot show: it is the same 404.
    expect(await isNotFound(() => generateMetadata(props(HIDDEN_HANDLE)))).toBe(true);
  });

  it("an employers-only profile opens for a verified employer, with the contact button", async () => {
    await signIn("employer_recruiter");
    render(await ProfilePage(props(EMPLOYERS_HANDLE)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(stored(EMPLOYERS_HANDLE).name);
    expect(screen.getByRole("link", { name: /Contact/ })).toHaveAttribute("href", `/employer/candidates/${EMPLOYERS_HANDLE}`);
    const meta = await generateMetadata(props(EMPLOYERS_HANDLE));
    expect(meta.robots).toMatchObject({ index: false });
  });

  it("contact button is for verified employers only", async () => {
    render(await ProfilePage(props(OPEN_HANDLE)));
    expect(screen.queryByRole("link", { name: /^Contact/ })).toBeNull();
  });

  it("the owner sees her hidden profile with a note on who else can", async () => {
    stored(OWN_HANDLE).visibility = "hidden";
    await signIn("engineer");
    render(await ProfilePage(props(OWN_HANDLE)));
    expect(screen.getByText(/Only you can see this profile/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Change who can see it" })).toHaveAttribute("href", "/me/settings/privacy");
  });

  it("escapes profile text and only links http(s) portfolio URLs", async () => {
    const p = stored(OPEN_HANDLE);
    p.headline = '<script>alert("x")</script>';
    p.portfolio = [
      { title: "Bad link", description: null, url: "javascript:alert(1)" },
      { title: "Good link", description: null, url: "https://portfolio.example/work" },
    ];
    const { container } = render(await ProfilePage(props(OPEN_HANDLE)));
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText('<script>alert("x")</script>')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("javascript:");
    expect(screen.getByText("Bad link").closest("a")).toBeNull();
    const good = screen.getByRole("link", { name: /Good link/ });
    expect(good).toHaveAttribute("href", "https://portfolio.example/work");
    expect(good.getAttribute("rel")).toContain("nofollow");
  });

  it("public profiles are indexable with a canonical", async () => {
    const meta = await generateMetadata(props(OPEN_HANDLE));
    expect(meta.alternates?.canonical).toBe(`/engineers/${OPEN_HANDLE}`);
    expect(meta.robots).toBeUndefined();
  });
});
