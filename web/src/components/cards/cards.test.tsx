import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { JobSummary } from "@/contracts/jobs";
import { CompanyCard } from "./CompanyCard";
import { CompanyTile, tileColours } from "./CompanyTile";
import { EngineerCard } from "./EngineerCard";
import { JobCard } from "./JobCard";
import { PriceCard } from "./PriceCard";

const KES = (amount: number) => ({ amount, currency: "KES" });

function job(over: Partial<JobSummary> = {}): JobSummary {
  return {
    id: "j1",
    slug: "senior-structural-engineer-mara",
    title: "Senior Structural Engineer",
    company: { name: "Mara Structures", slug: "mara-structures", logo: null, verified: true },
    location: "Nairobi, Kenya",
    remote: false,
    type: "Full-time",
    discipline: "Civil",
    salaryMin: KES(280000),
    salaryMax: KES(380000),
    postedAt: "2026-12-12T09:00:00Z",
    expiresAt: null,
    saved: false,
    ...over,
  };
}

describe("JobCard", () => {
  it("escapes script in title", () => {
    const evil = '<script>alert("x")</script>';
    const { container } = render(<JobCard job={job({ title: evil })} />);
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByRole("link", { name: evil })).toBeInTheDocument();
  });

  it("uses formatMoneyRange compact", () => {
    render(<JobCard job={job()} />);
    expect(screen.getByText(/KES 280k – 380k/)).toHaveTextContent("KES 280k – 380k / month");
  });

  it("shows From, Up to, and Salary not listed", () => {
    const { rerender } = render(<JobCard job={job({ salaryMax: null })} />);
    expect(screen.getByText(/From KES 280k/)).toHaveTextContent("From KES 280k / month");
    rerender(<JobCard job={job({ salaryMin: null })} />);
    expect(screen.getByText(/Up to KES 380k/)).toHaveTextContent("Up to KES 380k / month");
    rerender(<JobCard job={job({ salaryMin: null, salaryMax: null })} />);
    expect(screen.getByText("Salary not listed")).toBeInTheDocument();
  });

  it("links the title to the job and gives it an id for the save button", () => {
    render(<JobCard job={job()} saveSlot={<button type="button">Save</button>} />);
    const link = screen.getByRole("link", { name: "Senior Structural Engineer" });
    expect(link).toHaveAttribute("href", "/jobs/senior-structural-engineer-mara");
    expect(link).toHaveAttribute("id", "job-j1-title");
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("shows the verified tag only for verified employers", () => {
    const { rerender } = render(<JobCard job={job()} />);
    expect(screen.getByText("Verified")).toBeInTheDocument();
    rerender(<JobCard job={job({ company: { name: "Maji Works", slug: "maji-works", logo: null, verified: false } })} />);
    expect(screen.queryByText("Verified")).toBeNull();
  });
});

describe("CompanyTile", () => {
  it("shows the initial and a stable colour pair", () => {
    render(<CompanyTile name="savanna grid" />);
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(tileColours("Savanna Grid")).toEqual(tileColours("Savanna Grid"));
    expect(tileColours("")).toBeDefined();
  });
});

describe("CompanyCard", () => {
  it("links to the company and pluralises roles", () => {
    render(<CompanyCard company={{ slug: "savanna-grid", name: "Savanna Grid", industry: "Power", verified: true, openJobs: 1 }} />);
    expect(screen.getByRole("link", { name: "Savanna Grid" })).toHaveAttribute("href", "/companies/savanna-grid");
    expect(screen.getByText(/1 open role$/)).toBeInTheDocument();
  });
});

describe("EngineerCard", () => {
  it("shows at most four skills and a count of the rest", () => {
    render(
      <EngineerCard
        engineer={{
          handle: "wanjiru-kamau",
          name: "Wanjiru Kamau",
          headline: "Structural engineer",
          discipline: "Civil",
          location: "Nairobi",
          avatarUrl: null,
          skills: ["ETABS", "Revit", "Eurocode", "Site supervision", "BoQ"],
          registration: { body: "EBK", verified: true },
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Wanjiru Kamau" })).toHaveAttribute("href", "/engineers/wanjiru-kamau");
    expect(screen.getByText("+1 more")).toBeInTheDocument();
    expect(screen.getByText("EBK registered")).toBeInTheDocument();
  });
});

describe("PriceCard", () => {
  it("links the plan to the billing checkout stub", () => {
    render(<PriceCard plan={{ code: "growth", name: "Growth", price: KES(12000), period: "month", features: ["5 live jobs"] }} />);
    expect(screen.getByText("KES 12,000")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Choose Growth/ })).toHaveAttribute("href", "/billing/checkout/growth");
  });
});
