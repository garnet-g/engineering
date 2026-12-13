import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS, type JobDetail, type JobFilters } from "@/contracts/jobs";
import { FilterSheet } from "./FilterSheet";
import { JobFiltersBar } from "./JobFiltersBar";
import { JobPostingJsonLd } from "./JobPostingJsonLd";
import { ResultsAnnouncer } from "./ResultsAnnouncer";
import { SaveButton } from "./SaveButton";
import { toggleSavedAction } from "./actions";

vi.mock("./actions", () => ({ toggleSavedAction: vi.fn() }));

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
    render(<SaveButton job={JOB} viewer="anon" />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", `/login?next=%2Fjobs%2F${JOB.slug}`);
  });

  it("the heart is named after the job and is a 44px target", () => {
    render(
      <>
        <span id={`job-${JOB.id}-title`}>{JOB.title}</span>
        <SaveButton job={JOB} viewer="anon" />
      </>,
    );
    const link = screen.getByRole("link", { name: `Save ${JOB.title}` });
    expect(link.className).toMatch(/h-11/);
    expect(link.className).toMatch(/w-11/);
  });

  it("button variant reads Save for later", () => {
    render(<SaveButton job={JOB} viewer="anon" variant="button" />);
    expect(screen.getByRole("link", { name: /Save for later/ })).toBeInTheDocument();
  });

  it("signed in shows the saved state", () => {
    render(<SaveButton job={{ ...JOB, saved: true }} viewer="engineer" variant="button" />);
    expect(screen.getByRole("button", { name: /Saved/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("other signed-in roles get no save control", () => {
    const { container } = render(<SaveButton job={JOB} viewer="other" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("engineer: shows the new state at once, then keeps the server's answer", async () => {
    let resolve!: (v: { saved: boolean }) => void;
    vi.mocked(toggleSavedAction).mockReturnValueOnce(new Promise((r) => (resolve = r)));
    render(
      <>
        <span id={`job-${JOB.id}-title`}>{JOB.title}</span>
        <SaveButton job={{ ...JOB, saved: false }} viewer="engineer" />
      </>,
    );
    const heart = screen.getByRole("button", { name: `Save ${JOB.title}` });
    expect(heart).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(heart);
    await waitFor(() => expect(heart).toHaveAttribute("aria-pressed", "true"));
    expect(toggleSavedAction).toHaveBeenCalledWith(JOB.id);
    await act(async () => resolve({ saved: true }));
    expect(heart).toHaveAttribute("aria-pressed", "true");
  });

  it("engineer: a job that can no longer be saved goes back and says so", async () => {
    vi.mocked(toggleSavedAction).mockResolvedValueOnce({ error: "not_found" });
    render(<SaveButton job={{ ...JOB, saved: false }} viewer="engineer" variant="button" />);
    const button = screen.getByRole("button", { name: /Save for later/ });
    await act(async () => fireEvent.click(button));
    await waitFor(() => expect(screen.getByText("This job can no longer be saved.")).toBeInTheDocument());
    expect(button).toHaveAttribute("aria-pressed", "false");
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

  it("submitting moves focus to results heading after navigation", async () => {
    renderBar();
    await act(async () => {
      fireEvent.submit(screen.getByRole("search"));
    });
    expect(router.push).toHaveBeenCalledWith("/jobs", { scroll: false });
    await waitFor(() => expect(document.activeElement).toHaveAttribute("id", "results-title"));
  });

  it("a pointer change of a select navigates at once, drops the page and keeps focus on the select", async () => {
    const { container } = renderBar({ page: 3 });
    const select = container.querySelector<HTMLSelectElement>('select[name="location"]')!;
    select.focus();
    await act(async () => {
      fireEvent.pointerDown(select);
      fireEvent.change(select, { target: { value: "mombasa" } });
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?location=mombasa", { scroll: false });
    expect(document.activeElement).toBe(select);
  });

  it("a pointer click on a chip navigates at once and keeps focus on the chip", async () => {
    renderBar();
    const radio = screen.getByRole("radio", { name: "Electrical" });
    radio.focus();
    await act(async () => {
      fireEvent.pointerDown(radio);
      fireEvent.click(radio);
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?discipline=electrical", { scroll: false });
    expect(document.activeElement).toBe(radio);
  });

  /** Arrow keys in a radio group: keydown, then the browser checks the next radio (click + change). */
  async function arrowTo(name: string) {
    const radio = screen.getByRole("radio", { name });
    await act(async () => {
      fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
      radio.focus();
      fireEvent.click(radio);
    });
    return radio;
  }

  it("ArrowRight in the chip group does not call router.push", async () => {
    renderBar();
    screen.getByRole("radio", { name: "All disciplines" }).focus();
    await arrowTo("Civil");
    await arrowTo("Electrical");
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Electrical" })).toBeChecked();
  });

  it("Enter on a chip applies the filter and keeps focus there", async () => {
    renderBar();
    screen.getByRole("radio", { name: "All disciplines" }).focus();
    const civil = await arrowTo("Civil");
    await act(async () => {
      fireEvent.keyDown(civil, { key: "Enter" });
    });
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/jobs?discipline=civil", { scroll: false });
    expect(document.activeElement).toBe(civil);
  });

  it("Space on a chip applies the filter", async () => {
    renderBar();
    screen.getByRole("radio", { name: "All disciplines" }).focus();
    const civil = await arrowTo("Civil");
    await act(async () => {
      fireEvent.keyUp(civil, { key: " " });
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?discipline=civil", { scroll: false });
  });

  it("leaving the chip group applies the filter", async () => {
    renderBar();
    screen.getByRole("radio", { name: "All disciplines" }).focus();
    const software = await arrowTo("Software");
    const search = screen.getByRole("searchbox", { name: /search roles/i });
    await act(async () => {
      fireEvent.blur(software, { relatedTarget: search });
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?discipline=software", { scroll: false });
  });

  it("a keyboard change of a select waits for Enter, then applies and keeps focus", async () => {
    const { container } = renderBar();
    const select = container.querySelector<HTMLSelectElement>('select[name="type"]')!;
    select.focus();
    await act(async () => {
      fireEvent.keyDown(select, { key: "ArrowDown" });
      fireEvent.change(select, { target: { value: "full-time" } });
      fireEvent.keyDown(select, { key: "ArrowDown" });
      fireEvent.change(select, { target: { value: "part-time" } });
    });
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.keyDown(select, { key: "Enter" });
    });
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/jobs?type=part-time", { scroll: false });
    expect(document.activeElement).toBe(select);
  });

  it("a keyboard change of a select applies when the select loses focus", async () => {
    const { container } = renderBar();
    const select = container.querySelector<HTMLSelectElement>('select[name="sort"]')!;
    select.focus();
    await act(async () => {
      fireEvent.keyDown(select, { key: "ArrowDown" });
      fireEvent.change(select, { target: { value: "salary" } });
    });
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.blur(select);
    });
    expect(router.push).toHaveBeenCalledWith("/jobs?sort=salary", { scroll: false });
  });

  it("tabbing through unchanged controls never navigates", async () => {
    const { container } = renderBar();
    const select = container.querySelector<HTMLSelectElement>('select[name="location"]')!;
    await act(async () => {
      fireEvent.keyDown(select, { key: "Tab" });
      fireEvent.blur(select);
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("new filters from the URL update the controls without remounting them", () => {
    const { container, rerender } = renderBar({ location: "nairobi" });
    const select = container.querySelector<HTMLSelectElement>('select[name="location"]')!;
    select.focus();
    rerender(
      <>
        <JobFiltersBar filters={{ ...DEFAULT_FILTERS, location: "mombasa", discipline: "civil", q: "pump" }} />
        <h1 id="results-title" tabIndex={-1}>
          Engineering jobs
        </h1>
      </>,
    );
    expect(container.querySelector('select[name="location"]')).toBe(select);
    expect(select).toHaveValue("mombasa");
    expect(document.activeElement).toBe(select);
    expect(screen.getByRole("radio", { name: "Civil" })).toBeChecked();
    expect(screen.getByRole("searchbox", { name: /search roles/i })).toHaveValue("pump");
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
