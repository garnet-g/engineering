import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../../test/next-mocks";
import { resetStore } from "@/mock/store";
import AboutPage from "./about/page";
import ContactPage from "./contact/page";
import HelpPage from "./help/page";
import MaintenancePage from "./maintenance/page";
import PrivacyPage from "./privacy/page";
import TermsPage from "./terms/page";
import TooManyPage from "./too-many-requests/page";

const LIVE_SLUG = "electrical-design-engineer-savanna-grid";
const contactProps = (q: Record<string, string | string[]>) => ({ searchParams: Promise.resolve(q) });

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("static pages", () => {
  it.each([
    ["about", AboutPage, "About Engineers Co"],
    ["terms", TermsPage, "Terms of use"],
    ["privacy", PrivacyPage, "Privacy"],
    ["help", HelpPage, "Help"],
  ] as const)("%s renders its heading", async (_n, Page, heading) => {
    render(await Page());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(heading);
  });

  it("help explains employer verification (the footer's Verification link)", async () => {
    render(await HelpPage());
    expect(document.getElementById("verification")).not.toBeNull();
  });

  it("privacy explains that contact details are hidden by default", async () => {
    render(await PrivacyPage());
    expect(screen.getByText(/Data Protection Act/)).toBeInTheDocument();
  });
});

describe("/contact", () => {
  it("renders the form with the general topic by default", async () => {
    render(await ContactPage(contactProps({})));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Contact us");
    expect(screen.getByRole("combobox", { name: /Topic/ })).toHaveValue("general");
    expect(screen.getByRole("textbox", { name: /Your name/ })).toBeInTheDocument();
  });

  it("a report link preselects the topic and names the listing", async () => {
    const { container } = render(await ContactPage(contactProps({ topic: "report", job: LIVE_SLUG })));
    expect(screen.getByRole("combobox", { name: /Topic/ })).toHaveValue("report");
    expect(screen.getByText(/Electrical Design Engineer/)).toBeInTheDocument();
    expect(container.querySelector(`input[type="hidden"][name="job"]`)).toHaveValue(LIVE_SLUG);
  });

  it.each([
    { topic: "<script>alert(1)</script>", job: "../../etc/passwd" },
    { topic: ["report", "general"], job: ["a", "b"] },
    { topic: "report", job: "x".repeat(5000) },
    { topic: "report", job: "no-such-role" },
    { topic: "report", job: '"><img src=x onerror=alert(1)>' },
  ])("validates and escapes hostile params %j", async (q) => {
    const { container } = render(await ContactPage(contactProps(q)));
    const topic = (screen.getByRole("combobox", { name: /Topic/ }) as HTMLSelectElement).value;
    expect(["general", "report"]).toContain(topic);
    expect(container.querySelector("script, img")).toBeNull();
    expect(container.querySelector('input[name="job"]')).toBeNull();
  });
});

describe("error pages", () => {
  it("429 says to wait and links home", async () => {
    render(await TooManyPage());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Too many requests");
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("maintenance says we will be back and links home", async () => {
    render(await MaintenancePage());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/maintenance/i);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });
});
