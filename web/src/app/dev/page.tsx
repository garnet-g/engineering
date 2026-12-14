import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Checkbox } from "@/components/forms/Checkbox";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AdminShell } from "@/components/layout/AdminShell";
import { AppShell } from "@/components/layout/AppShell";
import { navFor } from "@/components/layout/nav";
import { PublicShell } from "@/components/layout/PublicShell";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import type { CurrentUser } from "@/contracts/auth";
import { cx } from "@/lib/cx";
import { isMockMode } from "@/lib/mode";
import { href } from "@/lib/routes";
import {
  demoAccounts,
  demoAuthLinks,
  demoCodes,
  mockOutbox,
  demoPasswordForToolbar,
  parseScenarios,
  SCENARIO_COOKIE,
  SCENARIO_LABELS,
  scenarioFlags,
  toolbarUser,
} from "@/services/dev";
import { resetStoreAction, setScenariosAction, switchAccountAction } from "./actions";

export const metadata: Metadata = { title: "Dev tools", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TITLE = "Dev tools";

/** Fixture handles and slugs (src/mock/fixtures) for quick checks; pages may not import src/mock. */
const STATE_LINKS: [string, string][] = [
  ["Profile: public, contact shown", href("profiles.public", { handle: "amina-otieno" })],
  ["Profile: public, contact hidden (demo engineer)", href("profiles.public", { handle: "wanjiru-kamau" })],
  ["Profile: verified employers only", href("profiles.public", { handle: "mercy-njeri" })],
  ["Profile: hidden (404)", href("profiles.public", { handle: "james-mwangi" })],
  ["Profile builder (sign in as the engineer)", href("profiles.overview")],
  ["Profile step: certifications (registration, certificate upload)", href("profiles.edit_step", { step: "certifications" })],
  ["Profile step: preferences (CV upload, saves itself)", href("profiles.edit_step", { step: "preferences" })],
  ["Apply: job with extra questions", href("jobs.apply", { slug: "electrical-design-engineer-savanna-grid" })],
  ["Apply: job without questions", href("jobs.apply", { slug: "senior-structural-engineer-mara-structures" })],
  ["Engineer dashboard (the empty lists scenario empties every list)", href("engineer.dashboard")],
  ["Applications: all, with status filter", href("jobs.my_applications")],
  ["Applications: interview stage", href("jobs.my_applications", {}, { status: "interview" })],
  ["Application: timeline, interview, messages", href("jobs.my_application", { id: "a-seed-geotech" })],
  ["Application: withdraw confirmation", href("jobs.my_application", { id: "a-seed-roads" }, { confirm: "withdraw" })],
  ["Application: rejected (cannot withdraw)", href("jobs.my_application", { id: "a-seed-network" })],
  ["Application: another engineer's (404)", href("jobs.my_application", { id: "a-seed-amina" })],
  ["Saved jobs (one expired)", href("jobs.saved")],
  ["Job alerts", href("jobs.alerts")],
  ["Job alerts: create prefilled from a search", href("jobs.alerts", {}, { from: "discipline=civil&location=mombasa&type=contract" })],
  ["403 No access", href("errors.forbidden")],
  ["404 Not found", "/no-such-page"],
  ["410 Closed job", href("jobs.detail", { slug: "site-engineer-drainage-kilele-construction" })],
  ["429 Too many requests", href("errors.too_many")],
  ["503 Maintenance", href("errors.maintenance")],
  ["Checkout stub", href("billing.checkout", { plan: "growth" })],
];

function Panel({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-card border border-line bg-white p-5 sm:p-6">
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      {text && <p className="mt-1 text-sm text-muted">{text}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function roleLabel(user: CurrentUser): string {
  return user.role === "employer" && user.companyRole ? `employer ${user.companyRole}` : user.role;
}

/**
 * Dev toolbar (mock host only, 404 otherwise): switch between the demo accounts, force scenarios
 * and reset the mock data. It keeps working under the server_error scenario. Every change is a
 * Server Action (POST).
 */
export default async function DevPage() {
  if (!isMockMode()) notFound();
  const scenarioCookie = (await cookies()).get(SCENARIO_COOKIE)?.value;
  const [user, accounts, password, flags] = [await toolbarUser(scenarioCookie), demoAccounts(), demoPasswordForToolbar(), scenarioFlags()];
  const active = parseScenarios(scenarioCookie);
  const codes = demoCodes();
  const outbox = mockOutbox();
  const stateLinks = [...STATE_LINKS, ...demoAuthLinks()];

  const body = (
    <div className="grid gap-5">
      <p className="text-[15px]" role="status">
        {user ? (
          <>
            Signed in as <b>{user.name}</b> ({roleLabel(user)}).
          </>
        ) : (
          "Not signed in."
        )}
      </p>

      <Panel id="dev-accounts" title="Demo accounts" text={`Switch without a password. On the login page every account uses the password below.`}>
        <form action={switchAccountAction} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {accounts.map((a) => {
            const current = user?.id === a.user.id;
            return (
              <button
                key={a.key}
                type="submit"
                name="account"
                value={a.key}
                aria-current={current ? "true" : undefined}
                className={cx(
                  "grid min-h-11 gap-0.5 rounded-btn border p-4 text-left transition-colors hover:border-ink",
                  current ? "border-accent-dark bg-sand" : "border-line bg-white",
                )}
              >
                <span className="flex items-center justify-between gap-2 font-semibold">
                  {a.label}
                  {current && <Badge tone="accent">Current</Badge>}
                </span>
                <span className="text-sm">{a.user.name}</span>
                <span className="break-all text-sm text-muted">{a.email}</span>
                {a.twofa && <span className="text-xs text-muted">Two-factor sign-in on</span>}
              </button>
            );
          })}
          <button
            type="submit"
            name="account"
            value="anonymous"
            aria-current={user ? undefined : "true"}
            className={cx(
              "grid min-h-11 gap-0.5 rounded-btn border p-4 text-left transition-colors hover:border-ink",
              user ? "border-line bg-white" : "border-accent-dark bg-sand",
            )}
          >
            <span className="font-semibold">Signed out</span>
            <span className="text-sm text-muted">Browse as a visitor</span>
          </button>
        </form>
        <p className="mt-4 text-sm">
          Demo password: <code className="rounded bg-sand px-1.5 py-0.5 font-semibold">{password}</code>
        </p>
      </Panel>

      <Panel
        id="dev-inbox"
        title="Mock inbox"
        text="What the mock would have emailed or texted, newest first. Sign-up, resend and forgot password add to it; a data reset empties it."
      >
        <p className="text-sm">
          Authenticator and text code: <code className="rounded bg-sand px-1.5 py-0.5 font-semibold">{codes.code}</code>. Recovery code:{" "}
          <code className="rounded bg-sand px-1.5 py-0.5 font-semibold">{codes.recovery}</code>.
        </p>
        {outbox.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing sent yet.</p>
        ) : (
          <ul className="mt-3 grid gap-2 text-sm" aria-label="Sent messages">
            {outbox.map((m) => (
              <li key={m.at + m.to + m.kind + (m.link ?? "")} className="rounded-btn border border-line p-3">
                <span className="font-semibold">{m.kind.replace(/_/g, " ")}</span> to <span className="break-all">{m.to}</span>
                <span className="block text-muted">{m.text}</span>
                {m.link && (
                  // A plain link: a prefetch must never open an emailed link.
                  <a href={m.link} className="inline-flex min-h-11 items-center break-all underline underline-offset-2">
                    Open the link
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="dev-scenarios" title="Scenarios" text="Force states the mock data does not show by default. Stored in a cookie for this browser.">
        <form action={setScenariosAction}>
          <fieldset>
            <legend className="sr-only">Active scenarios</legend>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {flags.map((flag) => (
                <Checkbox key={flag} name="flag" id={`flag-${flag}`} value={flag} label={SCENARIO_LABELS[flag]} defaultChecked={active.has(flag)} />
              ))}
            </div>
          </fieldset>
          <SubmitButton className="mt-4" pendingLabel="Saving…">
            Apply scenarios
          </SubmitButton>
        </form>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel id="dev-data" title="Mock data" text="Put every job, user and saved job back as the fixtures have them.">
          <form action={resetStoreAction}>
            <SubmitButton variant="secondary" pendingLabel="Resetting…">
              Reset mock data
            </SubmitButton>
          </form>
        </Panel>
        <Panel id="dev-links" title="Design">
          <Link href={href("dev.styleguide")} className={buttonClasses("secondary")}>
            Open the styleguide
          </Link>
        </Panel>
      </div>

      <Panel id="dev-states" title="States to check" text="Profiles in each visibility state and the error pages. Sign in as an employer to open the employers-only profile.">
        <ul className="grid gap-x-6 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {stateLinks.map(([label, to]) => (
            <li key={to}>
              <a href={to} className="inline-flex min-h-11 items-center underline underline-offset-2">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );

  if (!user) {
    return (
      <PublicShell user={null}>
        <div className="mx-auto w-full max-w-[1120px] px-4 py-8 sm:px-6">
          <h1 className="mb-5 text-[28px] font-bold">{TITLE}</h1>
          {body}
        </div>
      </PublicShell>
    );
  }
  if (user.role === "admin") {
    return (
      <AdminShell user={user} title={TITLE}>
        {body}
      </AdminShell>
    );
  }
  return (
    <AppShell user={user} nav={navFor(user)} title={TITLE}>
      {body}
    </AppShell>
  );
}
