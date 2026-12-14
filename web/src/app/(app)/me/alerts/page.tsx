import type { Metadata } from "next";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { MAX_ALERTS } from "@/contracts/alerts";
import { idleForm } from "@/contracts/core";
import { AlertForm } from "@/features/engineer/AlertForm";
import { AlertRow } from "@/features/engineer/AlertRow";
import { alertQuery, filtersFromParam } from "@/features/engineer/alerts";
import { Card, Flash } from "@/features/engineer/parts";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = { title: "Job alerts", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const DONE: Record<string, string> = {
  created: "Alert created. We will email you new jobs that match.",
  paused: "Alert paused. We will not email you about it until you resume it.",
  resumed: "Alert resumed.",
  deleted: "Alert deleted.",
};

/**
 * E07 job alerts: the engineer's alerts (pause, resume, delete) and a form to create one, prefilled
 * from `?from=<job search query>` (the "create an alert" link on the job list), re-parsed with
 * parseJobFilters. At most MAX_ALERTS alerts.
 */
export default async function AlertsPage({ searchParams }: Props) {
  const user = await requireRole("engineer");
  const sp = await searchParams;
  const alerts = await (await getServices()).jobs.alerts(user.id);
  const prefill = filtersFromParam(sp);
  const done = typeof sp.done === "string" && Object.hasOwn(DONE, sp.done) ? DONE[sp.done] : undefined;
  const full = alerts.length >= MAX_ALERTS;

  return (
    <AppShell user={user} nav={engineerNav(user)} title="Job alerts">
      {done && <Flash text={done} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <Card id="alerts-title" title="Your alerts">
          {alerts.length ? (
            <>
              <p className="text-sm text-muted">
                {alerts.length} of {MAX_ALERTS} alerts
              </p>
              <ul className="divide-y divide-line">
                {alerts.map((a) => (
                  <AlertRow key={a.id} alert={a} />
                ))}
              </ul>
            </>
          ) : (
            <EmptyState
              icon="bell"
              title="No alerts yet"
              text="Create an alert and we will email you when a job like it is posted. Or search for jobs and create one from the results."
              action={{ label: "Search jobs", href: href("jobs.list") }}
            />
          )}
        </Card>
        <Card id="create-title" title="Create an alert">
          {full ? (
            <p className="text-[15px]">You have {MAX_ALERTS} alerts, the most you can keep. Delete one to add another.</p>
          ) : (
            <AlertForm initial={idleForm({ ...alertQuery(prefill), frequency: "daily" })} />
          )}
        </Card>
      </div>
    </AppShell>
  );
}
