import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../test/next-mocks";
import { sessionCookieFor } from "../../test/session";
import { resetStore } from "@/mock/store";
import ErrorPage from "./error";
import ForbiddenPage from "./forbidden/page";
import NotFound from "./not-found";

vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), usePathname: () => "/x" }));

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("not-found", () => {
  it("is in the public shell with a way home and to jobs", async () => {
    render(await NotFound());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("We could not find that page");
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Home" })[0]).toHaveAttribute("href", "/");
  });

  it("shows the signed-in user's header", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    render(await NotFound());
    expect(screen.getByRole("button", { name: "Account menu" })).toBeInTheDocument();
  });

  it("still renders when the services fail (server_error)", async () => {
    setMockCookies({ ...(await sessionCookieFor("engineer")).jar, dev_scenario: "server_error" });
    render(await NotFound());
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
});

describe("error boundary", () => {
  it("is in the public shell, with Try again calling reset and a link home", () => {
    const reset = vi.fn();
    render(<ErrorPage error={new Error("boom")} reset={reset} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("banner")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("link", { name: "Home" })[0]).toHaveAttribute("href", "/");
    // Never shows the error's own text.
    expect(screen.queryByText("boom")).toBeNull();
  });
});

describe("403", () => {
  it("keeps its fixed message and links home", async () => {
    render(await ForbiddenPage({ searchParams: Promise.resolve({ reason: "<script>" }) }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You do not have access to this page");
    expect(screen.getByText("Error 403")).toBeInTheDocument();
    expect(screen.queryByText("<script>")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Home" })[0]).toHaveAttribute("href", "/");
  });
});
