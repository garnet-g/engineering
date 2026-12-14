import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, setMockCookies } from "../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../test/session";
import { resetStore } from "@/mock/store";
import CheckoutPage, { generateMetadata as checkoutMeta } from "../billing/checkout/[plan]/page";
import PricingPage from "./page";

const planProps = (plan: string) => ({ params: Promise.resolve({ plan }) });

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("/pricing", () => {
  it("pricing buttons link to /billing/checkout/<code>", async () => {
    render(await PricingPage());
    for (const [name, code] of [["Premium", "premium"], ["Pay per post", "pay_per_post"], ["Growth", "growth"], ["Scale", "scale"]]) {
      expect(screen.getByRole("link", { name: `Choose ${name}` })).toHaveAttribute("href", `/billing/checkout/${code}`);
    }
    // The free plan is a sign-up, not a checkout.
    expect(screen.getByRole("link", { name: "Create a free account" })).toHaveAttribute("href", "/register/engineer");
  });

  it("shows prices from the plans, employer and engineer sections, comparison and FAQ", async () => {
    render(await PricingPage());
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "For employers" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "For engineers" })).toBeInTheDocument();
    expect(screen.getByText(/^KES 12,000/)).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("rowheader", { name: "CV database search" })).toBeInTheDocument();
    expect(screen.getByText(/M-Pesa/)).toBeInTheDocument();
  });

  it("the comparison follows capabilities, not plan names", async () => {
    render(await PricingPage());
    const row = screen.getByRole("rowheader", { name: "CV database search" }).closest("tr")!;
    const cells = within(row).getAllByRole("cell").map((c) => c.querySelector(".sr-only")?.textContent);
    expect(cells).toEqual(["Not included", "Not included", "Included"]);
  });

  it("marks the signed-in employer's current plan instead of a button", async () => {
    setMockCookies((await sessionCookieFor("employer_owner")).jar); // Mara Structures, growth
    render(await PricingPage());
    expect(screen.queryByRole("link", { name: "Choose Growth" })).toBeNull();
    expect(screen.getByText("Your plan")).toBeInTheDocument();
  });

  it("shows the engineer's free plan as current", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    render(await PricingPage());
    expect(screen.queryByRole("link", { name: "Create a free account" })).toBeNull();
    expect(screen.getByText("Your plan")).toBeInTheDocument();
  });

  it("never shows a card form", async () => {
    const { container } = render(await PricingPage());
    expect(container.querySelector("form")).toBeNull();
    expect(container.innerHTML.toLowerCase()).not.toContain("stripe");
  });
});

describe("/billing/checkout/[plan]", () => {
  it("checkout stub shows billing service notice", async () => {
    const { container } = render(await CheckoutPage(planProps("growth")));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Growth");
    expect(screen.getByText(/Payments are handled by the billing service/)).toBeInTheDocument();
    expect(screen.getByText(/M-Pesa or Visa/)).toBeInTheDocument();
    expect(container.querySelector("form, input")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to pricing" })).toHaveAttribute("href", "/pricing");
  });

  it("is noindex", async () => {
    expect((await checkoutMeta(planProps("scale"))).robots).toMatchObject({ index: false });
  });

  it.each(["nope", "free", "<script>", "x".repeat(500), "GROWTH"])("unknown or free plan %j is 404", async (plan) => {
    expect(await isNotFound(() => CheckoutPage(planProps(plan)))).toBe(true);
  });
});
