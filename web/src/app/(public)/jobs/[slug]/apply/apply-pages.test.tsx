import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, redirectTarget, setMockCookies, setMockHeaders } from "../../../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../../../test/session";
import { createMockServices } from "@/mock";
import { EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { resetStore } from "@/mock/store";
import ApplyDonePage from "./done/page";
import ApplyPage from "./page";

vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), usePathname: () => "/jobs/x/apply", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const SLUG = "electrical-design-engineer-savanna-grid";
const props = (slug = SLUG) => ({ params: Promise.resolve({ slug }) });
const services = () => createMockServices({ flags: new Set(), now: () => new Date() });

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer", scenario?: string) {
  const jar = (await sessionCookieFor(account)).jar;
  setMockCookies(scenario ? { ...jar, dev_scenario: scenario } : jar);
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "x-ec-path": `/jobs/${SLUG}/apply` });
});
afterEach(() => vi.unstubAllEnvs());

describe("/jobs/[slug]/apply", () => {
  it("guards itself: signed out goes to login with next (middleware bypassed)", async () => {
    expect(await redirectTarget(() => ApplyPage(props()))).toBe(`/login?next=${encodeURIComponent(`/jobs/${SLUG}/apply`)}`);
  });

  it("employers get the 403 page", async () => {
    await signIn("employer_owner");
    expect(await redirectTarget(() => ApplyPage(props()))).toBe("/forbidden");
  });

  it("shows the form with the job's questions and the CSRF meta for uploads", async () => {
    await signIn();
    render(await ApplyPage(props()));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Apply for Electrical Design Engineer");
    expect(screen.getByRole("radio", { name: /Use the CV on my profile \(Wanjiru Kamau CV\.pdf\)/ })).toBeChecked();
    expect(screen.getByLabelText(/How much notice do you need to give\?/)).toBeRequired();
    expect(screen.getByRole("button", { name: "Send application" })).toBeInTheDocument();
    expect(document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")).toMatch(/^[0-9a-f]{32}$/);
  });

  it("apply blocked when email unverified: message, no form", async () => {
    await signIn("engineer", "email_unverified");
    render(await ApplyPage(props()));
    expect(screen.getByRole("heading", { name: "Verify your email address first" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Send a new link" })).toHaveAttribute("href", "/verify/email");
    expect(screen.queryByRole("button", { name: "Send application" })).toBeNull();
    expect(document.querySelector("form")).toBeNull();
  });

  it("apply blocked when profile low lists missing steps with links", async () => {
    await signIn("engineer", "profile_low");
    render(await ApplyPage(props()));
    expect(screen.getByRole("heading", { name: "Finish your profile to apply" })).toBeInTheDocument();
    expect(screen.getByText(/Your profile is 40% complete/)).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Missing from your profile" });
    const links = within(list).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/me/profile/education", "/me/profile/certifications", "/me/profile/portfolio", "/me/profile/preferences"]);
    expect(links[0]).toHaveTextContent("Add your education");
    expect(document.querySelector("form")).toBeNull();
  });

  it("already applied: says when, links to it, no form", async () => {
    await signIn();
    await services().applications.apply("u-eng-wanjiru", SLUG, { cvKey: null, coverLetter: "", answers: { "q-notice": "Now" } });
    render(await ApplyPage(props()));
    expect(screen.getByRole("heading", { name: "You have already applied" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your application" })).toHaveAttribute("href", `/jobs/${SLUG}/apply/done`);
    expect(document.querySelector("form")).toBeNull();
  });

  it("a job that is not live goes back to its page (410 there); unknown is 404", async () => {
    await signIn();
    expect(await redirectTarget(() => ApplyPage(props(EXPIRED_SLUG)))).toBe(`/jobs/${EXPIRED_SLUG}`);
    expect(await isNotFound(() => ApplyPage(props("no-such-job")))).toBe(true);
  });
});

describe("/jobs/[slug]/apply/done", () => {
  it("cover letter with script is escaped", async () => {
    await signIn();
    const evil = '<script>alert("x")</script><img src=x onerror="alert(1)">';
    await services().applications.apply("u-eng-wanjiru", SLUG, { cvKey: null, coverLetter: evil, answers: { "q-notice": "<b>now</b>" } });
    const { container } = render(await ApplyDonePage(props()));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Application sent");
    expect(screen.getByText(evil)).toBeInTheDocument();
    expect(screen.getByText("<b>now</b>")).toBeInTheDocument();
    expect(container.querySelector("script, img, b")).toBeNull();
    expect(container.innerHTML).toContain("&lt;script&gt;");
    expect(screen.getByRole("link", { name: "See your applications" })).toHaveAttribute("href", "/me/applications");
  });

  it("links the CV through its signed URL", async () => {
    await signIn();
    const { DEMO_CV_KEY } = await import("@/mock/fixtures/profiles");
    await services().applications.apply("u-eng-wanjiru", SLUG, { cvKey: DEMO_CV_KEY, coverLetter: "", answers: { "q-notice": "Now" } });
    render(await ApplyDonePage(props()));
    expect(screen.getByRole("link", { name: "Wanjiru Kamau CV.pdf" }).getAttribute("href")).toMatch(/^\/api\/mock-upload\/up_[\w-]+\?exp=\d+&sig=/);
  });

  it("without an application goes to the apply page; signed out to login", async () => {
    await signIn();
    expect(await redirectTarget(() => ApplyDonePage(props()))).toBe(`/jobs/${SLUG}/apply`);
    setMockCookies({});
    expect(await redirectTarget(() => ApplyDonePage(props()))).toMatch(/^\/login\?next=/);
  });

  it("never shows another engineer's application", async () => {
    await services().applications.apply("u-eng-wanjiru", SLUG, { cvKey: null, coverLetter: "Private letter", answers: { "q-notice": "Now" } });
    const { usersInStore } = await import("@/mock/services/auth");
    const { getStore } = await import("@/mock/store");
    const users = usersInStore(getStore());
    users.set("u-eng-amina", { ...structuredClone(users.get("u-eng-wanjiru")!), id: "u-eng-amina", name: "Amina Otieno" });
    const { sealSession } = await import("../../../../../../test/session");
    setMockCookies({ ec_session: await sealSession({ sid: "s", userId: "u-eng-amina", csrf: "c", issuedAt: Date.now() }) });
    expect(await redirectTarget(() => ApplyDonePage(props()))).toBe(`/jobs/${SLUG}/apply`);
  });
});
