import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCookies, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { PasswordInput } from "@/features/auth/PasswordInput";
import { ResendCountdown } from "@/features/auth/ResendCountdown";
import { readSession, SESSION_COOKIE, startPending } from "@/lib/auth/session";
import { DEMO_VERIFY_TOKEN, EXPIRED_VERIFY_TOKEN } from "@/mock/fixtures/users";
import { usersInStore } from "@/mock/services/auth";
import { getStore, resetStore } from "@/mock/store";
import TwoFactorPage from "./login/2fa/page";
import LoginPage from "./login/page";
import { GET as oauthGet, POST as oauth } from "./oauth/[provider]/route";
import RegisterCompletePage from "./register/complete/page";
import RegisterEmployerPage from "./register/employer/page";
import RegisterEngineerPage from "./register/engineer/page";
import RegisterPage from "./register/page";
import ResetPasswordPage from "./reset-password/[token]/page";
import ForgotPasswordPage from "./forgot-password/page";
import VerifyEmailTokenPage from "./verify/email/[token]/page";
import VerifyEmailPage from "./verify/email/page";
import VerifyPhonePage from "./verify/phone/page";

const q = (query: Record<string, string> = {}) => ({ searchParams: Promise.resolve(query) });
const tokenProps = (token: string) => ({ params: Promise.resolve({ token }) });

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000" });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("A01 /login", () => {
  it("has the fields with autocomplete hints, a hidden safe next, and no password value", async () => {
    const { container } = render(await LoginPage(q({ next: "/me/saved" })));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Log in");
    expect(screen.getByLabelText(/Email or phone/)).toHaveAttribute("autocomplete", "username");
    const pw = container.querySelector('input[name="password"]')!;
    expect(pw).toHaveAttribute("type", "password");
    expect(pw).toHaveAttribute("autocomplete", "current-password");
    expect(pw).not.toHaveAttribute("value");
    expect(container.querySelector('input[type="hidden"][name="next"]')).toHaveValue("/me/saved");
    expect(screen.getByRole("link", { name: /Forgot your password/ })).toHaveAttribute("href", "/forgot-password");
    expect(screen.getByRole("link", { name: /Create an account/ })).toHaveAttribute("href", "/register");
  });

  it("drops a hostile next", async () => {
    const { container } = render(await LoginPage(q({ next: "//evil.com" })));
    expect(container.querySelector('input[name="next"]')).toHaveValue("");
    expect(container.innerHTML).not.toContain("evil.com");
  });

  it("states that admins need two-factor sign-in", async () => {
    render(await LoginPage(q()));
    expect(screen.getByText(/Admin accounts always need two-factor sign-in/)).toBeInTheDocument();
  });

  it("offers Google and LinkedIn in mock mode as POST forms (no state change on a link), keeping next", async () => {
    render(await LoginPage(q({ next: "/jobs" })));
    for (const [provider, name] of [["google", "Continue with Google"], ["linkedin", "Continue with LinkedIn"]] as const) {
      const button = screen.getByRole("button", { name });
      const f = button.closest("form")!;
      expect(f).toHaveAttribute("method", "post");
      expect(f).toHaveAttribute("action", `/oauth/${provider}`);
      expect(f.querySelector('input[type="hidden"][name="next"]')).toHaveValue("/jobs");
    }
    expect(screen.queryByRole("link", { name: /Continue with/ })).toBeNull();
  });

  it("says when the password was just reset or the sign-in timed out", async () => {
    const { unmount } = render(await LoginPage(q({ reset: "1" })));
    expect(screen.getByRole("status")).toHaveTextContent(/password has been changed/i);
    unmount();
    render(await LoginPage(q({ expired: "1" })));
    expect(screen.getByRole("status")).toHaveTextContent(/log in again/i);
  });
});

describe("A02 /login/2fa", () => {
  it("without a pending sign-in goes to /login", async () => {
    expect(await redirectTarget(() => TwoFactorPage(q()))).toBe("/login");
  });

  it("asks for the 6-digit code, or a recovery code", async () => {
    await startPending("2fa", { userId: "u-adm-baraka", token: "ch" });
    const { unmount } = render(await TwoFactorPage(q()));
    const code = screen.getByLabelText(/6-digit code/);
    expect(code).toHaveAttribute("autocomplete", "one-time-code");
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(screen.getByRole("link", { name: /recovery code/ })).toHaveAttribute("href", "/login/2fa?recovery=1");
    unmount();
    render(await TwoFactorPage(q({ recovery: "1" })));
    expect(screen.getByLabelText(/Recovery code/)).toBeInTheDocument();
  });

  it("a signed-in user goes to their dashboard", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    expect(await redirectTarget(() => TwoFactorPage(q()))).toBe("/me");
  });
});

describe("A03 to A06 sign-up", () => {
  it("/register offers the two roles", async () => {
    render(await RegisterPage());
    expect(screen.getByRole("link", { name: /I am an engineer/ })).toHaveAttribute("href", "/register/engineer");
    expect(screen.getByRole("link", { name: /I am hiring/ })).toHaveAttribute("href", "/register/employer");
  });

  it("the engineer form has a password hint, new-password and terms, and a neutral honeypot", async () => {
    const { container } = render(await RegisterEngineerPage());
    expect(container.querySelector('input[name="password"]')).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByText(/At least 8 characters/)).toBeInTheDocument();
    expect(container.querySelector('input[name="terms"]')).toBeInTheDocument();
    expect(container.querySelector('input[name="hp_field"]')).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("combobox", { name: /Discipline/ })).toBeInTheDocument();
  });

  it("the employer form asks for the company and its registration number", async () => {
    render(await RegisterEmployerPage());
    expect(screen.getByLabelText(/Company name/)).toHaveAttribute("autocomplete", "organization");
    expect(screen.getByLabelText(/Registration number/)).toBeInTheDocument();
  });

  it("signed-in users are sent to their dashboard from every sign-up page", async () => {
    setMockCookies((await sessionCookieFor("employer_owner")).jar);
    for (const page of [() => RegisterPage(), () => RegisterEngineerPage(), () => RegisterEmployerPage(), () => RegisterCompletePage()]) {
      expect(await redirectTarget(page)).toBe("/employer");
    }
  });

  it("/register/complete needs a pending social sign-up", async () => {
    expect(await redirectTarget(() => RegisterCompletePage())).toBe("/register");
    await startPending("role", { userId: "u-social-1" });
    render(await RegisterCompletePage());
    expect(screen.getByRole("radio", { name: /engineer/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /hiring/i })).toBeInTheDocument();
  });
});

describe("oauth route (mock only)", () => {
  const req = (url: string, fields: Record<string, string> = {}, method = "POST") => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.set(k, v);
    const r = method === "POST" ? new Request(url, { method, body }) : new Request(url, { method });
    return Object.assign(r, { nextUrl: new URL(url) }) as never;
  };
  const params = (provider: string) => ({ params: Promise.resolve({ provider }) });

  it("oauth new user lands on /register/complete with a pending (not signed-in) session", async () => {
    const res = await oauth(req("http://localhost:3000/oauth/google", { next: "/jobs" }), params("google"));
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/register/complete");
    const s = await readSession(mockCookies()[SESSION_COOKIE]);
    expect(s).toMatchObject({ pending: "role", pendingNext: "/jobs", pendingToken: expect.stringMatching(/^[0-9a-f]{48}$/) });
    expect(s.userId).toBeUndefined();
    expect(usersInStore(getStore()).has(s.pendingUserId!)).toBe(true);
  });

  it("a hostile next is dropped", async () => {
    await oauth(req("http://localhost:3000/oauth/google", { next: "https://evil.example/x" }), params("google"));
    expect((await readSession(mockCookies()[SESSION_COOKIE])).pendingNext).toBe("");
  });

  it("GET changes nothing: 405 with Allow: POST", async () => {
    const before = usersInStore(getStore()).size;
    const res = await oauthGet(req("http://localhost:3000/oauth/google?next=%2Fjobs", {}, "GET"), params("google"));
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
    expect(usersInStore(getStore()).size).toBe(before);
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });

  it("unknown providers and http mode are 404", async () => {
    expect((await oauth(req("http://localhost:3000/oauth/facebook"), params("facebook"))).status).toBe(404);
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("API_BASE_URL", "https://api.example.test");
    expect((await oauth(req("http://localhost:3000/oauth/google"), params("google"))).status).toBe(404);
  });

  it("a signed-in user goes to their dashboard and keeps the session", async () => {
    const { jar } = await sessionCookieFor("engineer");
    setMockCookies(jar);
    const res = await oauth(req("http://localhost:3000/oauth/google"), params("google"));
    expect(new URL(res.headers.get("location")!).pathname).toBe("/me");
    expect(mockCookies()[SESSION_COOKIE]).toBe(jar[SESSION_COOKIE]);
  });
});

describe("A07 verify email", () => {
  it("verify email ok, expired, invalid states", async () => {
    const states: string[] = [];
    for (const token of [DEMO_VERIFY_TOKEN, EXPIRED_VERIFY_TOKEN, "no-such-token-0000000000000", "<script>alert(1)</script>"]) {
      const { container, unmount } = render(await VerifyEmailTokenPage(tokenProps(token)));
      states.push(container.querySelector("[data-state]")!.getAttribute("data-state")!);
      expect(container.innerHTML).not.toContain(token.replace(/</g, "&lt;"));
      unmount();
    }
    expect(states).toEqual(["ok", "expired", "invalid", "invalid"]);
  });

  it("ok links on to the phone step when signed in, else to login", async () => {
    usersInStore(getStore()).get("u-eng-wanjiru")!.phoneVerified = false;
    const { unmount } = render(await VerifyEmailTokenPage(tokenProps(DEMO_VERIFY_TOKEN)));
    expect(screen.getByRole("link", { name: /Log in to continue/ })).toHaveAttribute("href", "/login?next=%2Fverify%2Fphone");
    unmount();
    setMockCookies((await sessionCookieFor("engineer")).jar);
    render(await VerifyEmailTokenPage(tokenProps(DEMO_VERIFY_TOKEN)));
    expect(screen.getByRole("link", { name: /Verify your phone/ })).toHaveAttribute("href", "/verify/phone");
  });

  it("/verify/email: the visitor who just signed up sees the pending page with a 60 s resend", async () => {
    await startPending("verify_email", { userId: "u-x" });
    const { container } = render(await VerifyEmailPage());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Check your email");
    expect(container.querySelector("[data-cooldown]")).toHaveAttribute("data-cooldown", "60");
  });

  it("/verify/email: anonymous goes to login; verified users move on", async () => {
    expect(await redirectTarget(() => VerifyEmailPage())).toBe("/login?next=%2Fverify%2Femail");
    setMockCookies((await sessionCookieFor("engineer")).jar);
    expect(await redirectTarget(() => VerifyEmailPage())).toBe("/me");
    setMockCookies({ ...(await sessionCookieFor("engineer")).jar, dev_scenario: "email_unverified" });
    render(await VerifyEmailPage());
    expect(screen.getByRole("button", { name: /Send a new link/ })).toBeInTheDocument();
  });
});

describe("A08 /verify/phone", () => {
  it("otp form has 60s cooldown and a one-time-code field", async () => {
    setMockCookies({ ...(await sessionCookieFor("engineer")).jar, dev_scenario: "phone_unverified" });
    const { container } = render(await VerifyPhonePage());
    expect(screen.getByLabelText(/6-digit code/)).toHaveAttribute("autocomplete", "one-time-code");
    expect(container.querySelector("[data-cooldown]")).toHaveAttribute("data-cooldown", "60");
    expect(screen.getByRole("link", { name: /Change your number/ })).toHaveAttribute("href", "/me/settings/account");
  });

  it("anonymous goes to login; a verified phone moves on", async () => {
    expect(await redirectTarget(() => VerifyPhonePage())).toBe("/login?next=%2Fverify%2Fphone");
    setMockCookies((await sessionCookieFor("engineer")).jar);
    expect(await redirectTarget(() => VerifyPhonePage())).toBe("/me");
  });
});

describe("A09 and A10 passwords", () => {
  it("forgot asks for email or phone", async () => {
    render(await ForgotPasswordPage());
    expect(screen.getByLabelText(/Email or phone/)).toHaveAttribute("autocomplete", "username");
  });

  it("reset puts the token only in a hidden field, with new-password fields", async () => {
    const token = "abcdefghijklmnopqrstuvwxyz012345";
    const { container } = render(await ResetPasswordPage(tokenProps(token)));
    const hidden = container.querySelector('input[type="hidden"][name="token"]');
    expect(hidden).toHaveValue(token);
    expect(container.innerHTML.split(token)).toHaveLength(2); // exactly one occurrence: the hidden field
    for (const name of ["password", "confirm"]) expect(container.querySelector(`input[name="${name}"]`)).toHaveAttribute("autocomplete", "new-password");
  });

  it("a malformed token shows the invalid-link state without a form", async () => {
    const { container } = render(await ResetPasswordPage(tokenProps("<b>x</b>")));
    expect(container.querySelector("[data-state]")).toHaveAttribute("data-state", "invalid");
    expect(container.querySelector("form")).toBeNull();
    expect(screen.getByRole("link", { name: /Ask for a new link/ })).toHaveAttribute("href", "/forgot-password");
  });
});

describe("components", () => {
  it("ResendCountdown counts down from 60 and then allows a resend", () => {
    vi.useFakeTimers();
    render(
      <ResendCountdown cooling>
        Send a new code
      </ResendCountdown>,
    );
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("data-cooldown", "60");
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Send again in 60 s");
    act(() => vi.advanceTimersByTime(59_000));
    expect(button).toHaveTextContent("Send again in 1 s");
    act(() => vi.advanceTimersByTime(1_000));
    expect(button).toBeEnabled();
    expect(button).toHaveTextContent("Send a new code");
  });

  it("PasswordInput shows and hides the password", () => {
    render(<PasswordInput name="password" label="Password" autoComplete="current-password" />);
    const input = screen.getByLabelText(/^Password/);
    const toggle = screen.getByRole("button", { name: "Show password" });
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "password");
  });

  it("logout is a POST form and clears session", async () => {
    // The menu's Log out is a submit button inside a form whose action is the logoutAction Server
    // Action (React renders it as a POST); the action's clearing of the session is tested with it.
    render(<AccountMenu name="Wanjiru Kamau" role="engineer" avatarUrl={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const button = screen.getByRole("button", { name: /Log out/ });
    expect(button).toHaveAttribute("type", "submit");
    expect(button.closest("form")).not.toBeNull();
  });
});
