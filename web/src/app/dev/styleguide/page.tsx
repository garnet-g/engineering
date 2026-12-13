import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CompanyCard } from "@/components/cards/CompanyCard";
import { CompanyTile } from "@/components/cards/CompanyTile";
import { EngineerCard } from "@/components/cards/EngineerCard";
import { JobCard } from "@/components/cards/JobCard";
import { PriceCard } from "@/components/cards/PriceCard";
import { Checkbox } from "@/components/forms/Checkbox";
import { Chip, SkillTag } from "@/components/forms/Chip";
import { Field } from "@/components/forms/Field";
import { FormErrors } from "@/components/forms/FormErrors";
import { Radio } from "@/components/forms/Radio";
import { Select } from "@/components/forms/Select";
import { Stepper } from "@/components/forms/Stepper";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { PublicShell } from "@/components/layout/PublicShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon, ICONS } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { JobCardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { Tabs } from "@/components/ui/Tabs";
import { Toast } from "@/components/ui/Toast";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { formError } from "@/contracts/core";
import { href } from "@/lib/routes";
import { isMockMode } from "@/services";
import { sampleCompanies, sampleEngineers, sampleForm, sampleJobs, samplePages, samplePlans, sampleUsers } from "./samples";

export const metadata: Metadata = { title: "Styleguide", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const SECTIONS = [
  "tokens", "button", "badge", "chip", "verified-badge", "status-pill", "avatar", "empty-state", "tabs", "modal", "menu",
  "toast", "icon", "skeleton", "field", "select", "checkbox", "radio", "stepper", "submit-button", "form-errors",
  "company-tile", "job-card", "company-card", "engineer-card", "price-card", "pagination", "layouts",
] as const;

const TOKENS: [name: string, hex: string, cls: string][] = [
  ["ink", "#1d1a16", "bg-ink"],
  ["muted", "#6f685f", "bg-muted"],
  ["background", "#fffdf9", "bg-bg"],
  ["sand", "#f7f1e8", "bg-sand"],
  ["line", "#e9e2d8", "bg-line"],
  ["accent", "#e4581b", "bg-accent"],
  ["accent dark", "#c4460f", "bg-accent-dark"],
  ["teal", "#0f5b5c", "bg-teal"],
  ["success", "#1f7a4d", "bg-success"],
  ["warning", "#8a5a14", "bg-warning"],
  ["danger", "#b42318", "bg-danger"],
];

function Section({ id, file, note, children }: { id: (typeof SECTIONS)[number]; file: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className="scroll-mt-24 border-t border-line py-10">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`h-${id}`} className="text-2xl font-bold">
          {id.replace(/-/g, " ")}
        </h2>
        <code className="text-sm text-muted">components/{file}</code>
      </div>
      {note && <p className="-mt-3 mb-6 max-w-[64ch] text-muted">{note}</p>}
      {children}
    </section>
  );
}

function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SampleHeart({ id, saved }: { id: string; saved: boolean }) {
  return (
    <>
      <span id={`save-${id}-label`} hidden>
        Save
      </span>
      <button
        type="button"
        aria-pressed={saved}
        aria-labelledby={`save-${id}-label job-${id}-title`}
        className="grid h-11 w-11 place-items-center rounded-full drop-shadow-[0_1px_2px_rgba(0,0,0,.4)]"
      >
        <Icon name="heart" className={saved ? "!h-6 !w-6 fill-accent stroke-accent" : "!h-6 !w-6 fill-black/25 stroke-white"} />
      </button>
    </>
  );
}

/** Every component in each of its states. Mock mode only (see isMockMode); 404 otherwise. */
export default function StyleguidePage() {
  if (!isMockMode()) notFound();
  const tones: Tone[] = ["neutral", "accent", "teal", "success", "warning", "danger", "muted"];

  return (
    <PublicShell user={null}>
      <div className="mx-auto w-full max-w-[1240px] px-4 pb-16 sm:px-6">
        <div className="py-10">
          <h1 className="text-4xl font-extrabold">Styleguide</h1>
          <p className="mt-3 max-w-[60ch] text-lg text-muted">
            Every component in each of its states. Mock builds only. People, employers and figures below are sample data.
          </p>
          <nav aria-label="Components" className="mt-6 flex flex-wrap gap-2">
            {SECTIONS.map((s) => (
              <Chip key={s} href={`#${s}`}>
                {s}
              </Chip>
            ))}
          </nav>
        </div>

        <Section id="tokens" file="tailwind.config.ts">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
            {TOKENS.map(([name, hex, cls]) => (
              <li key={name} className="text-sm">
                <span className={`mb-2 block h-14 rounded-btn border border-line ${cls}`} />
                <b>{name}</b>
                <br />
                <code className="text-muted">{hex}</code>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-2">
            <p className="font-heading text-4xl font-extrabold tracking-[-0.02em] sm:text-5xl">Bricolage Grotesque</p>
            <p className="text-lg">DM Sans for body text: plain language, short sentences.</p>
            <p className="text-sm text-muted">Radius 20 on cards, 12 on buttons. Primary fills and active tabs use accent dark #c4460f.</p>
          </div>
        </Section>

        <Section id="button" file="ui/Button.tsx" note="Every button and button-link is at least 44px tall.">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <State label="primary">
              <div className="flex flex-wrap gap-2">
                <Button>Apply with your profile</Button>
                <Button icon="search">Search</Button>
              </div>
            </State>
            <State label="secondary / ghost / danger">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary">Save for later</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="danger">Delete alert</Button>
              </div>
            </State>
            <State label="link and small">
              <div className="flex flex-wrap gap-2">
                <Button href="#button" variant="secondary" size="sm">
                  Post a job
                </Button>
                <Button href="#button" size="sm">
                  Browse jobs
                </Button>
              </div>
            </State>
            <State label="disabled">
              <div className="flex flex-wrap gap-2">
                <Button disabled>Submit</Button>
                <Button href="#button" variant="secondary" disabled>
                  Next
                </Button>
              </div>
            </State>
          </div>
        </Section>

        <Section id="badge" file="ui/Badge.tsx">
          <div className="flex flex-wrap gap-2">
            {tones.map((t) => (
              <Badge key={t} tone={t}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Badge>
            ))}
          </div>
        </Section>

        <Section id="chip" file="forms/Chip.tsx" note="Filter chips: links mark the current filter; buttons toggle with aria-pressed. Skill tags are not interactive.">
          <div className="grid gap-6">
            <State label="default, active, link">
              <div className="flex flex-wrap gap-2">
                <Chip active>All disciplines</Chip>
                <Chip>Civil</Chip>
                <Chip>Electrical</Chip>
                <Chip href="#chip">Remote</Chip>
                <Chip href="#chip" active>
                  Posted this week
                </Chip>
              </div>
            </State>
            <State label="skill tag">
              <div className="flex flex-wrap gap-2">
                <SkillTag>Revit</SkillTag>
                <SkillTag>ETABS</SkillTag>
                <SkillTag>Eurocode</SkillTag>
                <SkillTag muted>+2 more</SkillTag>
              </div>
            </State>
          </div>
        </Section>

        <Section id="verified-badge" file="ui/VerifiedBadge.tsx">
          <div className="flex flex-wrap gap-8">
            <State label="verified">
              <VerifiedBadge verified />
            </State>
            <State label="pending">
              <VerifiedBadge verified={false} />
            </State>
          </div>
        </Section>

        <Section id="status-pill" file="ui/StatusPill.tsx" note="Application, job and account statuses.">
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              {["submitted", "viewed", "shortlisted", "interview", "hired", "rejected", "withdrawn"].map((s) => (
                <StatusPill key={s} status={s} />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {["draft", "pending_review", "live", "expired", "closed", "pending", "approved", "suspended"].map((s) => (
                <StatusPill key={s} status={s} />
              ))}
            </div>
          </div>
        </Section>

        <Section id="avatar" file="ui/Avatar.tsx" note="Initials when there is no photo. Inside a named control (the account button) it is decorative.">
          <div className="flex flex-wrap items-end gap-6">
            <State label="36">
              <Avatar name="Wanjiru Kamau" />
            </State>
            <State label="48">
              <Avatar name="Otieno Achieng" size={48} />
            </State>
            <State label="64, one name">
              <Avatar name="Njeri" size={64} />
            </State>
          </div>
        </Section>

        <Section id="empty-state" file="ui/EmptyState.tsx">
          <div className="grid gap-6 lg:grid-cols-2">
            <State label="with action">
              <EmptyState
                title="No roles match these filters"
                text="Try fewer filters, or get an email when a matching role is posted."
                action={{ label: "Clear filters", href: "#empty-state" }}
              />
            </State>
            <State label="text only">
              <EmptyState title="No messages yet" text="Employers who contact you will appear here." icon="msg" />
            </State>
          </div>
        </Section>

        <Section id="tabs" file="ui/Tabs.tsx" note="Each tab is its own URL. The current tab uses accent dark.">
          <Tabs
            label="Settings"
            current="privacy"
            items={[
              { key: "account", label: "Account", href: "#tabs" },
              { key: "privacy", label: "Privacy", href: "#tabs" },
              { key: "notifications", label: "Notifications", href: "#tabs", count: 2 },
              { key: "security", label: "Security", href: "#tabs" },
            ]}
          />
        </Section>

        <Section id="modal" file="ui/Modal.tsx" note="Focus moves inside and is trapped there. Escape, the close button or the backdrop closes it and focus returns to the button.">
          <Modal title="Withdraw application?" triggerLabel="Withdraw application">
            <p className="text-muted">
              The employer will no longer see your application for Senior Structural Engineer. You can apply again while the role is open.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" data-modal-close>
                Keep it
              </Button>
              <Button variant="danger" data-modal-close>
                Withdraw
              </Button>
            </div>
          </Modal>
        </Section>

        <Section id="menu" file="ui/Menu.tsx" note="Arrow keys move between items; Escape closes and returns focus to the button. The account menu's button is named only 'Account menu'.">
          <div className="flex flex-wrap items-start gap-10">
            <State label="account menu (engineer)">
              <AccountMenu name="Wanjiru Kamau" role="engineer" avatarUrl={null} align="start" />
            </State>
            <State label="generic, aligned start">
              <Menu
                label="Job actions"
                align="start"
                triggerClassName="inline-flex min-h-11 items-center gap-2 rounded-btn border border-line bg-white px-4 text-sm font-semibold hover:border-ink"
                trigger={
                  <>
                    Actions <Icon name="down" className="!h-4 !w-4" />
                  </>
                }
              >
                <a href="#menu">Edit job</a>
                <a href="#menu">View applicants</a>
                <button type="button">Close job</button>
              </Menu>
            </State>
          </div>
        </Section>

        <Section id="toast" file="ui/Toast.tsx" note="Errors use role=alert, the rest role=status.">
          <div className="grid max-w-2xl gap-2">
            <Toast tone="success">Your profile was saved.</Toast>
            <Toast tone="info">We sent a code to the number ending 214.</Toast>
            <Toast tone="warning">This role closes in 2 days.</Toast>
            <Toast tone="error">We could not send your application. Try again.</Toast>
            <Toast tone="info" dismissible={false}>
              Not dismissible.
            </Toast>
          </div>
        </Section>

        <Section id="icon" file="ui/Icon.tsx" note="Inline SVG sprite at public/sprite.svg. Icons are decorative; label the control that holds them.">
          <ul className="grid grid-cols-3 gap-3 text-xs sm:grid-cols-6 lg:grid-cols-10">
            {ICONS.map((n) => (
              <li key={n} className="flex flex-col items-center gap-2 rounded-btn border border-line bg-white p-3">
                <Icon name={n} />
                <code className="text-muted">{n}</code>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="skeleton" file="ui/Skeleton.tsx" note="Pulse is turned off under reduced motion.">
          <div role="status" className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            <span className="sr-only">Loading jobs</span>
            <JobCardSkeleton />
            <div className="grid content-start gap-2">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          </div>
        </Section>

        <Section id="field" file="forms/Field.tsx" note="Hints and errors are linked with aria-describedby; an error sets aria-invalid.">
          <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
            <Field name="title" label="Job title" hint="For example, Site Engineer, Roads." defaultValue={sampleForm.values.title} required />
            <Field name="email" label="Email address" type="email" autoComplete="email" defaultValue={sampleForm.values.email} error={formError(sampleForm, "email")} />
            <Field name="phone" label="Phone number" type="tel" placeholder="07xx xxx xxx" disabled />
            <Field name="cover_letter" label="Cover letter" type="textarea" hint="Optional. A few lines on why you fit the role." />
          </div>
        </Section>

        <Section id="select" file="forms/Select.tsx">
          <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
            <Select name="discipline" label="Discipline" options={["Civil", "Electrical", "Mechanical", "Software"]} placeholder="Any discipline" />
            <Select name="sg_type" label="Job type" options={[["full_time", "Full-time"], ["contract", "Contract"]]} defaultValue="contract" disabled />
            <Select name="body" label="Registration body" options={["EBK", "ERB", "IEK"]} placeholder="Choose one" error={formError(sampleForm, "body")} />
          </div>
        </Section>

        <Section id="checkbox" file="forms/Checkbox.tsx">
          <div className="grid max-w-xl gap-1">
            <Checkbox name="remote" label="Remote only" />
            <Checkbox name="alerts" label="Email me roles like this" defaultChecked hint="At most one email a day." />
            <Checkbox name="terms" label="I accept the terms" error={formError(sampleForm, "terms")} />
            <Checkbox name="marketing" label="Send me product news" disabled />
          </div>
        </Section>

        <Section id="radio" file="forms/Radio.tsx">
          <div className="grid max-w-3xl gap-8 sm:grid-cols-2">
            <Radio name="type" legend="Job type" options={[["full_time", "Full-time"], ["contract", "Contract"], ["graduate", "Graduate"]]} error={formError(sampleForm, "type")} />
            <Radio name="visibility" legend="Who can see your profile" options={[["public", "Everyone"], ["employers", "Signed-in employers"], ["hidden", "Only me"]]} defaultValue="employers" hint="You can change this at any time." />
          </div>
        </Section>

        <Section id="stepper" file="forms/Stepper.tsx">
          <div className="grid gap-6">
            <Stepper
              label="Profile steps"
              current="education"
              steps={[
                { key: "basics", label: "Basics", href: "#stepper" },
                { key: "experience", label: "Experience", href: "#stepper" },
                { key: "education", label: "Education", href: "#stepper" },
                { key: "skills", label: "Skills" },
                { key: "certifications", label: "Certifications" },
                { key: "portfolio", label: "Portfolio" },
                { key: "preferences", label: "Preferences" },
              ]}
            />
            <Stepper label="Job posting steps" current="details" steps={[{ key: "details", label: "Details" }, { key: "requirements", label: "Requirements" }, { key: "pay", label: "Pay" }, { key: "preview", label: "Preview" }]} />
          </div>
        </Section>

        <Section id="submit-button" file="forms/SubmitButton.tsx" note="aria-busy and disabled while its form's Server Action is pending.">
          <form className="flex flex-wrap gap-2">
            <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
            <SubmitButton variant="secondary">Send code again</SubmitButton>
          </form>
        </Section>

        <Section id="form-errors" file="forms/FormErrors.tsx">
          <div className="max-w-2xl">
            <FormErrors state={sampleForm} />
          </div>
        </Section>

        <Section id="company-tile" file="cards/CompanyTile.tsx" note="Blueprint-grid tile with the company initial; the colour pair is stable per name.">
          <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
            <State label="logo">
              <div className="flex gap-2">
                {sampleCompanies.map((c) => (
                  <CompanyTile key={c.slug} name={c.name} />
                ))}
              </div>
            </State>
            <State label="banner">
              <CompanyTile name="Mara Structures" variant="banner" />
            </State>
          </div>
        </Section>

        <Section id="job-card" file="cards/JobCard.tsx" note="Verified with a range and the save heart; saved with a minimum only; a maximum only; unverified without a salary.">
          <div className="grid gap-x-[22px] gap-y-[26px] sm:grid-cols-2 lg:grid-cols-4">
            {sampleJobs.map((j, i) => (
              <JobCard key={j.id} job={j} saveSlot={i < 2 ? <SampleHeart id={j.id} saved={j.saved} /> : undefined} />
            ))}
          </div>
        </Section>

        <Section id="company-card" file="cards/CompanyCard.tsx">
          <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {sampleCompanies.map((c) => (
              <CompanyCard key={c.slug} company={c} />
            ))}
          </div>
        </Section>

        <Section id="engineer-card" file="cards/EngineerCard.tsx">
          <div className="grid gap-3.5 lg:grid-cols-2">
            {sampleEngineers.map((e) => (
              <EngineerCard key={e.handle} engineer={e} />
            ))}
          </div>
        </Section>

        <Section id="price-card" file="cards/PriceCard.tsx" note="Placeholder plans. Buttons link to the billing service's checkout; this app never takes money.">
          <div className="grid gap-5 md:grid-cols-3">
            <PriceCard plan={samplePlans[0]!} />
            <PriceCard plan={samplePlans[1]!} />
            <PriceCard plan={samplePlans[2]!} current />
          </div>
        </Section>

        <Section id="pagination" file="ui/Pagination.tsx">
          <div className="grid gap-2">
            {samplePages.map(({ label, page }) => (
              <State key={label} label={label}>
                <Pagination page={page} hrefFor={(n) => (n > 1 ? `?page=${n}#pagination` : "#pagination")} />
              </State>
            ))}
          </div>
        </Section>

        <Section id="layouts" file="layout/*" note="This page uses the public shell: header (nav from 720px), footer, phone tab bar. The others open on their own pages with sample users.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["engineer", "App shell, engineer", "Sidebar from 1024px, tab bar with More below it."],
              ["employer", "App shell, employer owner", "Team appears for owners only."],
              ["admin", "Admin shell", "Environment strip; sections follow permissions."],
              ["auth", "Auth shell", "One card on sand, sample login form."],
            ].map(([shell, title, text]) => (
              <li key={shell}>
                <Link
                  href={href("dev.styleguide_shell", { shell: shell! })}
                  className="block h-full rounded-card border border-line bg-white p-5 transition-colors hover:border-ink"
                >
                  <b className="block font-heading text-lg">{title}</b>
                  <span className="text-sm text-muted">{text}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">Sample signed-in users: {Object.values(sampleUsers).map((u) => u.name).join(", ")}.</p>
        </Section>
      </div>
    </PublicShell>
  );
}
