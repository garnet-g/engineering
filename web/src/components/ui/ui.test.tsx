import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pageCount, type Page } from "@/contracts/core";
import { Avatar } from "./Avatar";
import { EmptyState } from "./EmptyState";
import { Icon } from "./Icon";
import { Pagination } from "./Pagination";
import { StatusPill } from "./StatusPill";
import { Tabs } from "./Tabs";
import { Toast } from "./Toast";
import { VerifiedBadge } from "./VerifiedBadge";

const page = (n: number, total: number): Page<unknown> => ({ items: [], page: n, perPage: 20, total });

describe("Icon", () => {
  it("uses the sprite and is hidden from assistive tech", () => {
    const { container } = render(<Icon name="search" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg.querySelector("use")).toHaveAttribute("href", "/sprite.svg#i-search");
  });

  it("category icons keep their c- prefix", () => {
    const { container } = render(<Icon name="c-civil" />);
    expect(container.querySelector("use")).toHaveAttribute("href", "/sprite.svg#c-civil");
  });
});

describe("Avatar", () => {
  it("shows initials with an image role and the name", () => {
    render(<Avatar name="Wanjiru Kamau" />);
    expect(screen.getByRole("img", { name: "Wanjiru Kamau" })).toHaveTextContent("WK");
  });

  it("decorative avatar adds no accessible name", () => {
    const { container } = render(<Avatar name="Wanjiru Kamau" decorative />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});

describe("StatusPill", () => {
  it("labels pending_review as In review", () => {
    render(<StatusPill status="pending_review" />);
    expect(screen.getByText("In review")).toBeInTheDocument();
  });

  it("capitalises other statuses", () => {
    render(<StatusPill status="shortlisted" />);
    expect(screen.getByText("Shortlisted")).toBeInTheDocument();
  });
});

describe("VerifiedBadge", () => {
  it("verified and pending states", () => {
    const { rerender } = render(<VerifiedBadge verified />);
    expect(screen.getByText("Verified employer")).toBeInTheDocument();
    rerender(<VerifiedBadge verified={false} />);
    expect(screen.getByText("Verification pending")).toBeInTheDocument();
  });
});

describe("Tabs", () => {
  it("marks the current tab and colours it accent dark", () => {
    render(
      <Tabs
        label="Settings"
        current="privacy"
        items={[
          { key: "account", label: "Account", href: "/me/settings/account" },
          { key: "privacy", label: "Privacy", href: "/me/settings/privacy" },
        ]}
      />,
    );
    const active = screen.getByRole("link", { name: "Privacy" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active).toHaveClass("text-accent-dark", "min-h-11");
    expect(screen.getByRole("link", { name: "Account" })).not.toHaveAttribute("aria-current");
  });
});

describe("Pagination", () => {
  it("renders nothing for a single page", () => {
    const { container } = render(<Pagination page={page(1, 4)} hrefFor={(n) => `/jobs?page=${n}`} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("links neighbours, marks the current page and disables previous on page 1", () => {
    render(<Pagination page={page(1, 95)} hrefFor={(n) => `/jobs?page=${n}`} />);
    expect(pageCount(page(1, 95))).toBe(5);
    expect(screen.getByText("Previous page").closest("[aria-disabled]")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/jobs?page=2");
    expect(screen.getByRole("link", { name: "Page 5" })).toHaveAttribute("href", "/jobs?page=5");
    expect(screen.getByText("1").closest("[aria-current]")).toHaveAttribute("aria-current", "page");
  });

  it("middle page shows a gap and both directions", () => {
    render(<Pagination page={page(3, 200)} hrefFor={(n) => `/jobs?page=${n}`} />);
    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute("href", "/jobs?page=2");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/jobs?page=4");
    expect(screen.getByRole("link", { name: "Page 10" })).toBeInTheDocument();
    expect(screen.getAllByText("…").length).toBe(1);
  });
});

describe("EmptyState", () => {
  it("renders title, text and an optional action", () => {
    render(<EmptyState title="No messages yet" text="Employers who contact you appear here." action={{ label: "Browse jobs", href: "/jobs" }} />);
    expect(screen.getByRole("heading", { name: "No messages yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse jobs" })).toHaveAttribute("href", "/jobs");
  });
});

describe("Toast", () => {
  it("uses role status for info and alert for errors, and can be dismissed", () => {
    const { rerender } = render(<Toast tone="success">Saved.</Toast>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    rerender(<Toast tone="error">Could not send.</Toast>);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not send.");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
