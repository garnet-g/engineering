import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS, type JobDetail, type JobFilters } from "@/contracts/jobs";
import { FilterSheet } from "./FilterSheet";
import { JobFiltersBar } from "./JobFiltersBar";
import { JobPostingJsonLd } from "./JobPostingJsonLd";
import { ResultsAnnouncer } from "./ResultsAnnouncer";
import { SaveButton } from "./SaveButton";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() };
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useRouter: () => router }));

beforeEach(() => {
  for (const fn of Object.values(router)) fn.mockReset();
});

const KES = (amount: number) => ({ amount, currency: "KES" });
const JOB: JobDetail = {
  id: "j-1",
  slug: "senior-structural-engineer-mara-structures",
  title: "Senior Structural Engineer",
  company: { name: "Mara Structures", slug: "mara-structures", logo: null, verified: true },
  location: "Nairobi",
  remote: false,
  type: "Full-time",
  discipline: "Civil",
  salaryMin: KES(280000),
  salaryMax: KES(380000),
  postedAt: "2026-12-12T09:00:00Z",
  expiresAt: "2027-01-11T09:00:00Z",
  saved: false,
  descriptionHtml: "<p>Lead structural design.</p>",
  responsibilities: [],
  requirements: [],
  skills: [],
  registrationRequired: "EBK",
  applicantCount: 3,
  status: "live",
  similar: [],
};

function jsonLd(container: HTMLElement): string {
  return container.querySelector('script[type="application/ld+json"]')!.innerHTML;
}

describe("JobPostingJsonLd", () => {
  it("renders JobPosting data", () => {
    const { container } = render(<JobPostingJsonLd job={JOB} />);
    const data = JSON.parse(jsonLd(container));
    expect(data["@type"]).toBe("JobPosting");
    expect(data.title).toBe("Senior Structural Engineer");
    expect(data.hiringOrganization.name).toBe("Mara Structures");
    expect(data.employmentType).toBe("FULL_TIME");
    expect(data.baseSalary.value).toMatchObject({ minValue: 280000, maxValue: 380000, unitText: "MONTH" });
    expect(data.jobLocation.address.addressCountry).toBe("KE");
    expect(data).not.toHaveProperty("jobLocationType");
  });

  it("escapes less-than", () => {
    const evil = { ...JOB, title: "</script><script>alert(1)</script>", company: { ...JOB.company, name: "<!--x" } };
    const { container } = render(<JobPostingJsonLd job={evil} />);
    const raw = jsonLd(container);
    expect(raw).not.toContain("</script");
    expect(raw).not.toContain("<");
    expect(raw).toContain("\\u003c/script\\u003e");
    expect(JSON.parse(raw).title).toBe(evil.title);
  });

  it("marks remote jobs and leaves out missing salary", () => {
    const { container } = render(<JobPostingJsonLd job={{ ...JOB, remote: true, salaryMin: null, salaryMax: null }} />);
    const data = JSON.parse(jsonLd(container));
    expect(data.jobLocationType).toBe("TELECOMMUTE");
    expect(data).not.toHaveProperty("baseSalary");
  });
});

describe("ResultsAnnouncer", () => {
  it("announces count in aria-live polite", () => {
    render(<ResultsAnnouncer total={14} page={1} pages={2} />);
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent("14 jobs found");
    expect(region).toHaveTextContent("page 1 of 2");
  });

  it("says one job and no jobs plainly", () => {
    const { rerender } = render(<ResultsAnnouncer total={1} page={1} pages={1} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^1 job found$/);
    rerender(<ResultsAnnouncer total={0} page={1} pages={1} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^No jobs found$/);
  });
});

describe("SaveButton", () => {
  it("anonymous renders a link to login with next set to the job", () => {
    render(<SaveButton job={JOB} signedIn={false} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", `/login?next=%2Fjobs%2F${JOB.slug}`);
  });

  it("the heart is named after the job and is a 44px target", () => {
    render(
      <>
        <span id={`job-${JOB.id}-title`}>{JOB.title}</span>
        <SaveButton job={JOB} signedIn={false} />
      </>,
    );
    const link = screen.getByRole("link", { name: `Save ${JOB.title}` });
    expect(link.className).toMatch(/h-11/);
    expect(link.className).toMatch(/w-11/);
  });

  it("button variant reads Save for later", () => {
    render(<SaveButton job={JOB} signedIn={false} variant="button" />);
    expect(screen.getByRole("link", { name: /Save for later/ })).toBeInTheDocument();
  });

  it("signed in shows the saved state", () => {
    render(<SaveButton job={{ ...JOB, saved: true }} signedIn variant="button" />);
    expect(screen.getByRole("button", { name: /Saved/ })).toHaveAttribute("aria-pressed", "true");
  });
});

function renderBar(filters: Partial<JobFilters> = {}) {
  return render(
    <>
      <JobFiltersBar filters={{ ...DEFAULT_FILTERS, ...filters }} />
      <h1 id="results-title" tabIndex={-1}>
        Engineering jobs
      </h1>
    </>,
  );
}

describe("JobFiltersBar", () => {
  it("is a GET form to /jobs that works without JavaScript", () => {
    const { container } = renderBar({ q: "pump", discipline: "civil" });
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/jobs");
    expect(form).toHaveAttribute("role", "search");
    expect(screen.getByRole("searchbox", { name: /search roles/i })).toHaveValue("pump");
    expect(screen.getByRole("radio", { name: "Civil" })).toBeChecked();
    for (const name of ["location", "type", "salary_min", "posted_within", "sort"]) {
      expect(container.querySelector(`select[name="${name}"]`)).not.toBeNull();
    }
  });

  it("pushes a clean URL in a transition on submit", async () => {
    renderBar();
    fireEvent.change(screen.getByRole("searchbox", { name: /search roles/i }), { target: { value: "  civil  3d " } });
    await act(async () => {
      fireEvent.submit(screen.getByRole("search"));
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?q=civil+3d", { scroll: false });
  });

  it("changing a select navigates at once and drops the page", async () => {
    const { container } = renderBar({ page: 3 });
    await act(async () => {
      fireEvent.change(container.querySelector('select[name="location"]')!, { target: { value: "mombasa" } });
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?location=mombasa", { scroll: false });
  });

  it("moves focus to results heading after navigation", async () => {
    renderBar();
    await act(async () => {
      fireEvent.click(screen.getByRole("radio", { name: "Electrical" }));
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?discipline=electrical", { scroll: false });
    await waitFor(() => expect(document.activeElement).toHaveAttribute("id", "results-title"));
  });

  it("keeps the input value escaped text, never markup", () => {
    const { container } = renderBar({ q: "<script>alert(1)</script>" });
    expect(screen.getByRole("searchbox", { name: /search roles/i })).toHaveValue("<script>alert(1)</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).toContain('value="&lt;script&gt;alert(1)&lt;/script&gt;"');
  });

  it("discipline chips contain their sr-only radios (no page widening on phones)", () => {
    renderBar();
    // An absolutely positioned sr-only input escapes the scrolling chip row unless its label is positioned.
    expect(screen.getByRole("radio", { name: "Civil" }).closest("label")).toHaveClass("relative");
  });

  it("shows how many sheet filters are set", () => {
    renderBar({ location: "nairobi", type: "contract" });
    expect(screen.getByRole("button", { name: /Filters/ })).toHaveTextContent("2");
  });
});

describe("FilterSheet", () => {
  function Sheet() {
    return (
      <FilterSheet count={0}>
        <label>
          Location
          <select name="location">
            <option value="">Any</option>
          </select>
        </label>
      </FilterSheet>
    );
  }

  it("opens as a dialog, focuses its title, Escape closes and returns focus", async () => {
    render(<Sheet />);
    const toggle = screen.getByRole("button", { name: /Filters/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    await waitFor(() => expect(document.activeElement).toHaveTextContent("Filters"));
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(toggle);
  });

  it("the close button closes it", () => {
    render(<Sheet />);
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    fireEvent.click(screen.getByRole("button", { name: "Close filters" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
