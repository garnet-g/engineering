import "server-only";
import type {
  AuthResult,
  CurrentUser,
  RegisterEmployerInput,
  RegisterEngineerInput,
  SignupRole,
  TotpResult,
  VerifyEmailResult,
} from "@/contracts/auth";
import type { FormState } from "@/contracts/core";
import type { AuthService } from "@/contracts/services";
import { ApiError, apiFetch } from "../client";
import type { HttpConfig } from "../index";

const IN_USE: Record<string, string> = { email: "An account already uses this email address.", phone: "An account already uses this phone number." };

/** 422 `{ errors }` and 409 `{ field }` as FormState; anything else is rethrown. */
function registrationError(e: unknown): FormState {
  if (e instanceof ApiError && e.status === 422 && e.body && typeof e.body === "object" && "errors" in e.body) {
    const raw = (e.body as { errors: unknown }).errors;
    const errors: Record<string, string[]> = {};
    if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw)) if (Array.isArray(v)) errors[k] = v.filter((m): m is string => typeof m === "string");
    }
    return { status: "error", values: {}, errors, formErrors: [] };
  }
  if (e instanceof ApiError && e.status === 409) {
    const field = (e.body as { field?: unknown } | null)?.field === "phone" ? "phone" : "email";
    return { status: "error", values: {}, errors: { [field]: [IN_USE[field]!] }, formErrors: [] };
  }
  throw e;
}

const VERIFY_RESULTS: readonly VerifyEmailResult[] = ["ok", "expired", "invalid"];

export class HttpAuthService implements AuthService {
  constructor(protected readonly cfg: HttpConfig) {}

  authenticate(identifier: string, password: string): Promise<AuthResult> {
    return apiFetch("/auth/login", { method: "POST", body: { identifier, password }, baseUrl: this.cfg.baseUrl });
  }

  async getUser(userId: string, sessionToken: string | null): Promise<CurrentUser | null> {
    if (!sessionToken) return null;
    try {
      // The user's own backend session token, so a revocation on the backend signs them out here.
      return await apiFetch(`/auth/users/${encodeURIComponent(userId)}`, { baseUrl: this.cfg.baseUrl, token: sessionToken });
    } catch (e) {
      // 404: no such user. 401: the backend session was revoked or expired. Either way, nobody is signed in.
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return null;
      throw e;
    }
  }

  async logout(sessionToken: string): Promise<void> {
    try {
      await apiFetch("/auth/logout", { method: "POST", baseUrl: this.cfg.baseUrl, token: sessionToken });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // already ended
      throw e;
    }
  }

  async registerEngineer(values: RegisterEngineerInput): Promise<{ userId: string; challenge: string } | FormState> {
    return this.register("/auth/register/engineer", values);
  }

  async registerEmployer(values: RegisterEmployerInput): Promise<{ userId: string; challenge: string } | FormState> {
    return this.register("/auth/register/employer", values);
  }

  private async register(path: string, values: RegisterEngineerInput | RegisterEmployerInput): Promise<{ userId: string; challenge: string } | FormState> {
    let r: unknown;
    try {
      r = await apiFetch(path, { method: "POST", body: values, baseUrl: this.cfg.baseUrl });
    } catch (e) {
      return registrationError(e);
    }
    const { userId, challenge } = (r ?? {}) as { userId?: unknown; challenge?: unknown };
    if (typeof userId !== "string" || typeof challenge !== "string") throw new Error("Unexpected registration response");
    return { userId, challenge };
  }

  async verifyTotp(userId: string, code: string, challenge: string | null): Promise<TotpResult | null> {
    try {
      return await apiFetch("/auth/2fa", { method: "POST", body: { userId, code, challenge }, baseUrl: this.cfg.baseUrl });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  }

  async verifyEmail(token: string): Promise<VerifyEmailResult> {
    const r = await apiFetch<{ result?: unknown }>("/auth/verify-email", { method: "POST", body: { token }, baseUrl: this.cfg.baseUrl });
    return VERIFY_RESULTS.find((v) => v === r?.result) ?? "invalid";
  }

  async resendEmail(userId: string, challenge: string | null): Promise<void> {
    if (challenge === null) {
      await apiFetch("/auth/verify-email/resend", { method: "POST", body: { userId }, baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
      return;
    }
    await apiFetch("/auth/verify-email/resend", { method: "POST", body: { userId, challenge }, baseUrl: this.cfg.baseUrl });
  }

  async sendPhoneOtp(userId: string): Promise<void> {
    await apiFetch("/auth/phone/send", { method: "POST", body: { userId }, baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
  }

  async verifyPhone(userId: string, code: string): Promise<boolean> {
    const r = await apiFetch<{ verified?: unknown }>("/auth/phone/verify", { method: "POST", body: { userId, code }, baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
    return r?.verified === true;
  }

  async requestPasswordReset(identifier: string): Promise<void> {
    await apiFetch("/auth/password-reset", { method: "POST", body: { identifier }, baseUrl: this.cfg.baseUrl });
  }

  async resetPassword(token: string, password: string): Promise<boolean> {
    const r = await apiFetch<{ ok?: unknown }>("/auth/password-reset/confirm", { method: "POST", body: { token, password }, baseUrl: this.cfg.baseUrl });
    return r?.ok === true;
  }

  async completeSocialSignup(userId: string, role: SignupRole, challenge: string): Promise<boolean> {
    try {
      await apiFetch("/auth/social/complete", { method: "POST", body: { userId, role, challenge }, baseUrl: this.cfg.baseUrl });
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return false;
      throw e;
    }
  }
}
