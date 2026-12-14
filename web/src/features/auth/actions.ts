"use server";

import { redirect } from "next/navigation";
import type { CurrentUser, Role } from "@/contracts/auth";
import { fromZodError, type FormState } from "@/contracts/core";
import { takeCooldown } from "@/lib/auth/cooldown";
import { currentPage, identifierLimit, publicActionGuard, requireUser, type PublicActionGate } from "@/lib/auth/guards";
import { loginUrl, safeNext } from "@/lib/auth/safe-next";
import { countPendingTry, endSession, getSession, readPending, startPending, startSession } from "@/lib/auth/session";
import { href, roleDashboard } from "@/lib/routes";
import { getServices } from "@/services";
import { revokeBestEffort } from "./logout";
import {
  codeSchema,
  completeSchema,
  forgotSchema,
  HONEYPOT,
  isTokenShaped,
  loginSchema,
  recoverySchema,
  registerEmployerSchema,
  registerEngineerSchema,
  resetSchema,
} from "./schemas";
import { withFloor } from "./timing";

// Every action here calls a guard as its first statement: publicActionGuard (a per-client limit) for
// the public steps, requireUser for logout. Sign-up, reset requests and resends are also limited per
// email, phone or account (identifierLimit), quietly: over the limit the visitor gets the usual
// answer and nothing is sent, so the limit cannot be used to find out who has an account. Passwords, codes and tokens are never put back into the
// returned FormState: only the fields listed for each form are echoed.

/** Wrong codes allowed in one pending sign-in before it ends (the service also locks the account). */
const MAX_CODE_TRIES = 5;

const MSG = {
  wrongLogin: "Incorrect email or password",
  unavailable: "We could not sign you in just now. Try again in a minute.",
  busy: "Something went wrong on our side. Try again in a minute.",
  wrongCode: "That code did not work. Check it and try again.",
  badLink: "This reset link has expired or is not valid. Ask for a new one.",
  signupExpired: "This sign-up has expired. Continue with Google or LinkedIn again.",
  adminNeeds2fa: "Admin accounts must use two-factor sign-in. Contact support to set it up.",
  forgot: "If an account uses that email address or phone number, we have sent it a link to reset the password. The link works for 1 hour.",
  resentEmail: "We sent a new link. It can take a minute or two to arrive.",
  resentPhone: "We texted a new code. It can take a minute to arrive.",
} as const;

function minutes(seconds: number): string {
  const n = Math.max(1, Math.ceil(seconds / 60));
  return `${n} minute${n === 1 ? "" : "s"}`;
}

const tooMany = (what: string, retryAfter: number) => `Too many ${what}. Try again in ${minutes(retryAfter)}.`;

/** String form fields named in `names` (others, and files, are ignored). */
function pick(fd: FormData, names: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) {
    const v = fd.get(n);
    if (typeof v === "string") out[n] = v;
  }
  return out;
}

function str(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
}

function fail(values: Record<string, string>, message: string): FormState {
  return { status: "error", values, errors: {}, formErrors: [message] };
}

const isFormState = (v: unknown): v is FormState => typeof v === "object" && v !== null && "status" in v && "errors" in v;

/** Where a new account goes once it is fully set up (base spec 5.3 flows). */
function onboarding(role: Role): string {
  if (role === "engineer") return href("profiles.overview");
  if (role === "employer") return href("employers.setup");
  return roleDashboard(role);
}

/**
 * A01 log in. Wrong email or password, unknown account and a closed account all give the same
 * message. A second factor (or any admin) goes through /login/2fa first; the session id is new on
 * success. Then `next` (through safeNext) or the role's dashboard.
 */
export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("login");
  const next = safeNext(str(fd, "next"), "");
  const values = { identifier: str(fd, "identifier"), next };
  if (!gate.allowed) return fail(values, tooMany("attempts", gate.retryAfter));
  const parsed = loginSchema.safeParse({ identifier: values.identifier, password: str(fd, "password") });
  if (!parsed.success) return fromZodError(parsed.error, values);

  const services = await getServices();
  let user: CurrentUser | null = null;
  let result;
  try {
    result = await withFloor(() => services.auth.authenticate(parsed.data.identifier, parsed.data.password));
    if (result.status === "ok" && result.userId) user = await services.auth.getUser(result.userId, result.sessionToken ?? null);
  } catch {
    return fail(values, MSG.unavailable);
  }

  if (result.status === "rate_limited") return fail(values, tooMany("attempts", result.retryAfter ?? 60));
  if (result.status === "needs_2fa" && result.userId) {
    await startPending("2fa", { userId: result.userId, token: result.challenge, next });
    redirect(href("auth.two_factor"));
  }
  if (result.status !== "ok" || !user) return fail(values, MSG.wrongLogin);
  if (user.role === "admin") {
    // Admins always need the second factor; a backend that skipped it does not get to sign one in.
    const token = result.sessionToken;
    if (token) await revokeBestEffort(() => services.auth.logout(token));
    return fail(values, MSG.adminNeeds2fa);
  }
  await startSession(user.id, { sid: result.sessionToken });
  redirect(safeNext(next, roleDashboard(user.role)));
}

/**
 * A02 second factor. Needs the pending sign-in the password step left (10 minutes). Five wrong
 * codes end it (back to the login page); the service also locks the account after five, so a
 * replayed cookie gains nothing. Success rotates the session and signs the user in.
 */
export async function twoFactorAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("twofa");
  const pending = await readPending("2fa");
  if (!pending?.userId) {
    const stale = (await getSession()).pending === "2fa";
    if (stale) await endSession();
    redirect(stale ? href("auth.login", {}, { expired: "1" }) : href("auth.login"));
  }
  const mode = str(fd, "mode") === "recovery" ? "recovery" : "totp";
  const values = { mode };
  if (!gate.allowed) return fail(values, tooMany("attempts", gate.retryAfter));
  const parsed = (mode === "recovery" ? recoverySchema : codeSchema).safeParse({ code: str(fd, "code") });
  if (!parsed.success) return fromZodError(parsed.error, values);

  const services = await getServices();
  let user: CurrentUser | null = null;
  let sessionToken: string | undefined;
  try {
    const ok = await services.auth.verifyTotp(pending.userId, parsed.data.code, pending.token ?? null);
    if (ok) {
      sessionToken = ok.sessionToken;
      user = await services.auth.getUser(pending.userId, ok.sessionToken);
    }
  } catch {
    return fail(values, MSG.unavailable);
  }
  if (!user) {
    if ((await countPendingTry()) >= MAX_CODE_TRIES) {
      await endSession();
      redirect(href("auth.login", {}, { expired: "1" }));
    }
    return fail(values, MSG.wrongCode);
  }
  await startSession(user.id, { sid: sessionToken });
  redirect(safeNext(pending.next, roleDashboard(user.role)));
}

const ENGINEER_FIELDS = ["name", "email", "phone", "discipline", "terms"] as const;
const EMPLOYER_FIELDS = ["contactName", "email", "phone", "companyName", "registrationNumber", "terms"] as const;

/**
 * The end of every sign-up, new account or not: a pending "check your email" step and the A07
 * page. An email or phone already in use looks exactly the same to the visitor (the owner is
 * emailed instead), so sign-up cannot be used to find out who has an account.
 */
async function afterSignup(created: { userId: string; challenge: string } | null): Promise<never> {
  await startPending("verify_email", created ? { userId: created.userId, token: created.challenge } : {});
  redirect(href("auth.verify_email_pending"));
}

/** The shared sign-up steps. The caller passes its own publicActionGuard("signup") result. */
async function register(
  gate: PublicActionGate,
  kind: "engineer" | "employer",
  fd: FormData,
): Promise<FormState> {
  const values = pick(fd, kind === "engineer" ? ENGINEER_FIELDS : EMPLOYER_FIELDS);
  if (!gate.allowed) return fail(values, tooMany("sign-ups from here", gate.retryAfter));
  const ip = gate.clientIp;
  const trap = fd.get(HONEYPOT);
  if (typeof trap === "string" && trap.trim() !== "") return afterSignup(null);

  const input = { ...values, password: str(fd, "password") };
  const services = await getServices();
  let created: { userId: string; challenge: string } | FormState | null;
  if (kind === "engineer") {
    const parsed = registerEngineerSchema.safeParse(input);
    if (!parsed.success) return fromZodError(parsed.error, values);
    const { terms: _t, ...rest } = parsed.data;
    void _t;
    try {
      created = await withFloor(async () => (signupAllowed(rest.email, rest.phone, ip) ? services.auth.registerEngineer({ ...rest, acceptedTerms: true }) : null));
    } catch {
      return fail(values, MSG.busy);
    }
  } else {
    const parsed = registerEmployerSchema.safeParse(input);
    if (!parsed.success) return fromZodError(parsed.error, values);
    const { terms: _t, ...rest } = parsed.data;
    void _t;
    try {
      created = await withFloor(async () => (signupAllowed(rest.email, rest.phone, ip) ? services.auth.registerEmployer({ ...rest, acceptedTerms: true }) : null));
    } catch {
      return fail(values, MSG.busy);
    }
  }
  if (created === null) return afterSignup(null); // over the per-identifier limit: looks like any sign-up
  if (!isFormState(created)) return afterSignup(created);
  // Email or phone errors from the service mean "in use" (their format was checked above): never
  // shown, whatever else is wrong. With nothing else left, the same answer as a new account.
  const { email: _e, phone: _p, ...errors } = created.errors;
  void _e;
  void _p;
  if (Object.keys(errors).length === 0 && created.formErrors.length === 0) return afterSignup(null);
  return { status: "error", values, errors, formErrors: created.formErrors };
}

/** Counts this sign-up against both its email and its phone number (3 an hour each, per client address when known). */
function signupAllowed(email: string, phone: string, ip: string | null): boolean {
  const byEmail = identifierLimit("signup", email, ip);
  const byPhone = identifierLimit("signup", phone, ip);
  return byEmail && byPhone;
}

/** A04 engineer sign-up. Does not sign in: the A07 page asks for the emailed link. */
export async function registerEngineerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("signup");
  return register(gate, "engineer", fd);
}

/** A05 employer sign-up (the contact becomes the company's owner). As registerEngineerAction. */
export async function registerEmployerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("signup");
  return register(gate, "employer", fd);
}

/**
 * A06 after a social sign-in made a new account: choose a role and accept the terms. Needs that
 * pending step; signs the user in with a new session, then `next` or onboarding.
 */
export async function completeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("complete");
  const pending = await readPending("role");
  if (!pending?.userId) redirect(href("auth.register"));
  const values = pick(fd, ["role", "terms"]);
  if (!gate.allowed) return fail(values, tooMany("attempts", gate.retryAfter));
  const parsed = completeSchema.safeParse(values);
  if (!parsed.success) return fromZodError(parsed.error, values);
  if (!pending.token) return fail(values, MSG.signupExpired);
  let ok: boolean;
  try {
    ok = await (await getServices()).auth.completeSocialSignup(pending.userId, parsed.data.role, pending.token);
  } catch {
    return fail(values, MSG.busy);
  }
  if (!ok) return fail(values, MSG.signupExpired);
  await startSession(pending.userId);
  redirect(safeNext(pending.next, onboarding(parsed.data.role)));
}

/**
 * Send another verify-email link (A07) or phone code (A08), at most once a minute and 3 times in
 * 10 minutes per account (past that: the same answer, nothing sent). Email: the signed-in user, or
 * the visitor who just signed up, bound to that sign-up's challenge (a duplicate sign-up gets the
 * same answer and nothing is sent). Phone: signed-in users only.
 */
export async function resendAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("resend");
  const channel = str(fd, "channel") === "phone" ? "phone" : "email";
  const values = { channel };
  if (!gate.allowed) return fail(values, tooMany("requests", gate.retryAfter));
  const ip = gate.clientIp;

  let userId: string | null = gate.user?.id ?? null;
  // null: the signed-in user (the service checks their session); else the sign-up's challenge.
  let challenge: string | null = null;
  let key: string;
  if (gate.user) {
    key = `${channel}:${gate.user.id}`;
  } else if (channel === "phone") {
    redirect(loginUrl(await currentPage()));
  } else {
    const pending = await readPending("verify_email");
    if (!pending) redirect(loginUrl(href("auth.verify_email_pending")));
    userId = pending.userId && pending.token ? pending.userId : null;
    challenge = pending.token ?? null;
    key = `email:${userId ?? `signup:${(await getSession()).csrf ?? ""}`}`;
  }
  const wait = takeCooldown(key);
  if (!wait.ok) return fail(values, `Wait ${wait.retryAfter} second${wait.retryAfter === 1 ? "" : "s"} before asking again.`);
  try {
    const auth = (await getServices()).auth;
    await withFloor(async () => {
      if (!userId || !identifierLimit("resend", key, ip)) return;
      if (channel === "phone") await auth.sendPhoneOtp(userId);
      else await auth.resendEmail(userId, challenge);
    });
  } catch {
    return fail(values, MSG.busy);
  }
  // `sent` only restarts the page's countdown (a new key each time).
  return { status: "ok", values: { ...values, sent: String(Date.now()) }, errors: {}, formErrors: [], message: channel === "phone" ? MSG.resentPhone : MSG.resentEmail };
}

/** A08 phone code for the signed-in user; then onboarding for their role. */
export async function verifyPhoneAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("otp");
  if (!gate.allowed) return fail({}, tooMany("attempts", gate.retryAfter));
  const user = gate.user ?? (await requireUser());
  const parsed = codeSchema.safeParse({ code: str(fd, "code") });
  if (!parsed.success) return fromZodError(parsed.error, {});
  let ok: boolean;
  try {
    ok = await (await getServices()).auth.verifyPhone(user.id, parsed.data.code);
  } catch {
    return fail({}, MSG.busy);
  }
  if (!ok) return fail({}, MSG.wrongCode);
  redirect(onboarding(user.role));
}

/**
 * A09 forgot password: one neutral answer whether or not an account matches, and also once the
 * identifier has had 3 requests in the hour (then nothing is sent).
 */
export async function forgotAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("forgot");
  const values = { identifier: str(fd, "identifier") };
  if (!gate.allowed) return fail(values, tooMany("requests", gate.retryAfter));
  const ip = gate.clientIp;
  const parsed = forgotSchema.safeParse(values);
  if (!parsed.success) return fromZodError(parsed.error, values);
  try {
    await withFloor(async () => {
      if (identifierLimit("forgot", parsed.data.identifier, ip)) await (await getServices()).auth.requestPasswordReset(parsed.data.identifier);
    });
  } catch {
    return fail(values, MSG.busy);
  }
  return { status: "ok", values: {}, errors: {}, formErrors: [], message: MSG.forgot };
}

/**
 * A10 set a new password with the emailed token (a hidden field). An expired, used or unknown token
 * gets one neutral error. On success any session in this browser ends and the login page says so.
 */
export async function resetAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("reset");
  if (!gate.allowed) return fail({}, tooMany("attempts", gate.retryAfter));
  const parsed = resetSchema.safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return fromZodError(parsed.error, {});
  const token = str(fd, "token");
  if (!isTokenShaped(token)) return fail({}, MSG.badLink);
  let ok: boolean;
  try {
    ok = await withFloor(async () => (await getServices()).auth.resetPassword(token, parsed.data.password));
  } catch {
    return fail({}, MSG.busy);
  }
  if (!ok) return fail({}, MSG.badLink);
  await endSession();
  redirect(href("auth.login", {}, { reset: "1" }));
}

/**
 * A11 log out (a POST, from the account menu). Guarded like every action: an expired session goes to
 * login. The backend session is revoked first, best effort: the cookie is cleared even when that
 * fails or hangs (after LOGOUT_TIMEOUT_MS), then home with `signed_out=1`.
 */
export async function logoutAction(): Promise<never> {
  await requireUser();
  const { sid } = await getSession();
  // Best effort and at most LOGOUT_TIMEOUT_MS: a slow or failing backend never keeps the cookie alive.
  if (sid) await revokeBestEffort(async () => (await getServices()).auth.logout(sid));
  await endSession();
  redirect(href("home.index", {}, { signed_out: "1" }));
}
