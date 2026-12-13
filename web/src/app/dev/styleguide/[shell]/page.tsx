import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobCard } from "@/components/cards/JobCard";
import { Checkbox } from "@/components/forms/Checkbox";
import { Field } from "@/components/forms/Field";
import { FormErrors } from "@/components/forms/FormErrors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AdminShell } from "@/components/layout/AdminShell";
import { AppShell } from "@/components/layout/AppShell";
import { AuthShell } from "@/components/layout/AuthShell";
import { employerNav, engineerNav } from "@/components/layout/nav";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusPill } from "@/components/ui/StatusPill";
import { Toast } from "@/components/ui/Toast";
import { href } from "@/lib/routes";
import { isMockMode } from "@/services";
import { sampleJobs, sampleUsers } from "../samples";

export const metadata: Metadata = { title: "Styleguide: shells", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const SHELLS = ["engineer", "employer", "admin", "auth"] as const;

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-white p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

const back = (
  <Button href={href("dev.styleguide")} variant="ghost" size="sm" className="hidden sm:inline-flex">
    Styleguide
  </Button>
);

/** Layout previews with sample users. Mock mode only (see isMockMode); 404 otherwise. */
export default async function ShellPreview({ params }: { params: Promise<{ shell: string }> }) {
  if (!isMockMode()) notFound();
  const { shell } = await params;
  if (!(SHELLS as readonly string[]).includes(shell)) notFound();

  if (shell === "auth") {
    return (
      <AuthShell>
        <h1 className="text-2xl font-bold">Log in</h1>
        <p className="mt-1 text-muted">Sample form for the auth shell.</p>
        <form className="mt-6 grid gap-5">
          <FormErrors state={{ status: "error", values: {}, errors: {}, formErrors: ["Email or password is wrong."] }} />
          <Field name="email" label="Email address" type="email" autoComplete="email" />
          <Field name="password" label="Password" type="password" autoComplete="current-password" />
          <Checkbox name="remember" label="Keep me signed in on this device" />
          <SubmitButton className="w-full">Log in</SubmitButton>
        </form>
      </AuthShell>
    );
  }

  const body = (
    <div className="grid gap-5">
      <Toast tone="info">This is a layout preview with sample data.</Toast>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Applications">
          <ul className="grid gap-3 text-[15px]">
            {sampleJobs.slice(0, 3).map((j, i) => (
              <li key={j.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{j.title}</span>
                <StatusPill status={["submitted", "shortlisted", "viewed"][i]!} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Messages">
          <EmptyState title="No messages yet" text="Employers who contact you will appear here." icon="msg" />
        </Panel>
      </div>
      <Panel title="New matches">
        <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
          {sampleJobs.slice(0, 3).map((j) => (
            <JobCard key={j.id} job={j} />
          ))}
        </div>
      </Panel>
    </div>
  );

  if (shell === "admin") {
    return (
      <AdminShell user={sampleUsers.admin} title="Admin dashboard" actions={back}>
        {body}
      </AdminShell>
    );
  }
  const user = shell === "employer" ? sampleUsers.employer : sampleUsers.engineer;
  const nav = shell === "employer" ? employerNav(user) : engineerNav(user);
  return (
    <AppShell user={user} nav={nav} title="Dashboard" actions={back}>
      {body}
    </AppShell>
  );
}
