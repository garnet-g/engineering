import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, redirectTarget, setMockCookies, setMockHeaders } from "../../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../../test/session";
import { resetStore } from "@/mock/store";
import EngineerLayout from "../layout";
import StepPage from "./[step]/page";
import OverviewPage from "./page";

vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), usePathname: () => "/me/profile", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const step = (s: string) => ({ params: Promise.resolve({ step: s }) });
const search = (q: Record<string, string> = {}) => ({ searchParams: Promise.resolve(q) });

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer", scenario?: string) {
  const jar = (await sessionCookieFor(account)).jar;
  setMockCookies(scenario ? { ...jar, dev_scenario: scenario } : jar);
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "x-ec-path": "/me/profile/basics" });
});
afterEach(() => vi.unstubAllEnvs());

describe("engineer area guards (middleware bypassed)", () => {
  it("layout, overview and step page send visitors to login and others to 403", async () => {
    for (const fn of [() => EngineerLayout({ children: null }), () => OverviewPage(search()), () => StepPage(step("basics")), () => StepPage(step("nope"))]) {
      setMockCookies({});
      expect(await redirectTarget(fn)).toBe("/login?next=%2Fme%2Fprofile%2Fbasics");
      await signIn("employer_owner");
      expect(await redirectTarget(fn)).toBe("/forbidden");
    }
  });
});

describe("/me/profile (E02)", () => {
  it("shows completeness, every section with its status, the public link and the visibility form", async () => {
    await signIn("engineer", "profile_low");
    render(await OverviewPage(search({ saved: "visibility" })));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your profile");
    expect(screen.getByRole("status")).toHaveTextContent("Saved. Your profile visibility is updated.");
    expect(screen.getByRole("meter", { name: /Profile strength/ })).toHaveAttribute("aria-valuenow", "40");
    const sections = within(screen.getByRole("region", { name: "Sections" })).getAllByRole("listitem");
    expect(sections).toHaveLength(7);
    expect(within(sections[0]!).getByText("Done")).toBeInTheDocument();
    expect(within(sections[2]!).getByText("To do")).toBeInTheDocument();
    expect(within(sections[2]!).getByRole("link", { name: "Add education" })).toHaveAttribute("href", "/me/profile/education");
    expect(screen.getByRole("link", { name: "View your public profile" })).toHaveAttribute("href", "/engineers/wanjiru-kamau");
    expect(screen.getByRole("radio", { name: "Anyone" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save visibility" })).toBeInTheDocument();
  });

  it("an unknown flash shows nothing", async () => {
    await signIn();
    render(await OverviewPage(search({ saved: "<script>" })));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("/me/profile/[step] (E03)", () => {
  it("unknown step is 404", async () => {
    await signIn();
    for (const s of ["nope", "BASICS", "constructor", "%2e%2e"]) expect(await isNotFound(() => StepPage(step(s))), s).toBe(true);
  });

  it("renders the step with the stepper, saved values and the meter", async () => {
    await signIn();
    render(await StepPage(step("certifications")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Profile: Certifications");
    expect(screen.getByRole("navigation", { name: "Profile sections" })).toBeInTheDocument();
    expect(screen.getByLabelText("Registered with")).toHaveValue("EBK");
    expect(screen.getByLabelText("Registration number")).toHaveValue("A-10231");
    expect(screen.getByRole("group", { name: "Certificate 1" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Add another certificate/ })).toBeInTheDocument();
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeInTheDocument();
  });

  it("preferences shows the profile CV in the upload field", async () => {
    await signIn();
    render(await StepPage(step("preferences")));
    expect(screen.getByText("Wanjiru Kamau CV.pdf")).toBeInTheDocument();
    expect(screen.getByLabelText(/When can you start\?/)).toHaveValue("One month notice");
    expect(screen.getByRole("button", { name: "Save and finish" })).toBeInTheDocument();
  });

  it("profile text with markup renders as text", async () => {
    await signIn();
    const { profilesInStore } = await import("@/mock/services/profiles");
    const { getStore } = await import("@/mock/store");
    profilesInStore(getStore()).get("wanjiru-kamau")!.bio = "<script>alert(1)</script>";
    const { container } = render(await StepPage(step("basics")));
    expect(screen.getByLabelText("About you")).toHaveValue("<script>alert(1)</script>");
    expect(container.querySelector("script")).toBeNull();
  });
});
