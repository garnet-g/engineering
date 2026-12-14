import type { Metadata } from "next";
import Link from "next/link";
import { Radio } from "@/components/forms/Radio";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PROFILE_STEPS, VISIBILITY_LABELS, type Visibility } from "@/contracts/profiles";
import { visibilityAction } from "@/features/profile/actions";
import { CompletenessMeter } from "@/features/profile/CompletenessMeter";
import { STEP_INFO } from "@/features/profile/fields";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = { title: "Your profile", robots: { index: false, follow: false } };

const FLASH: Record<string, string> = { visibility: "Saved. Your profile visibility is updated.", "1": "Saved. Your profile is up to date." };

const VISIBILITY_HINTS: Record<Visibility, string> = {
  public: "Anyone can find and open your profile.",
  employers: "Only signed-in employers whose company we have checked.",
  hidden: "Nobody but you. Employers still see the profile you send with an application.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** E02 profile overview: completeness, each section's status, the public preview and who can see it. */
export default async function ProfileOverviewPage({ searchParams }: Props) {
  const user = await requireRole("engineer");
  const profile = await (await getServices()).profiles.getOwn(user.id);
  const saved = (await searchParams).saved;
  const flash = typeof saved === "string" ? FLASH[saved] : undefined;
  const missing = new Set(profile.completeness.missing.map((m) => m.step));

  return (
    <AppShell user={user} nav={engineerNav(user)} title="Your profile">
      {flash && (
        <p role="status" className="mb-5 flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-3 text-[15px] text-success">
          <Icon name="check" />
          {flash}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section aria-labelledby="sections-title" className="rounded-card border border-line bg-white p-4 sm:p-6">
          <h2 id="sections-title" className="text-xl font-bold">
            Sections
          </h2>
          <p className="mt-1 text-[15px] text-muted">Each section saves on its own. Do them in any order.</p>
          <ol className="mt-4 divide-y divide-line">
            {PROFILE_STEPS.map((step, i) => {
              const done = !missing.has(step);
              return (
                <li key={step} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand text-sm font-bold" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{STEP_INFO[step].title}</span>
                    {!done && <span className="block text-sm text-muted">{profile.completeness.missing.find((m) => m.step === step)?.label}</span>}
                  </span>
                  <Badge tone={done ? "success" : "warning"}>{done ? "Done" : "To do"}</Badge>
                  <Link
                    href={href("profiles.edit_step", { step })}
                    aria-label={`${done ? "Edit" : "Add"} ${STEP_INFO[step].title.toLowerCase()}`}
                    className={buttonClasses("secondary", "sm")}
                  >
                    {done ? "Edit" : "Add"}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
        <aside className="grid gap-4">
          <CompletenessMeter completeness={profile.completeness} compact />
          <section aria-labelledby="visibility-title" className="rounded-card border border-line bg-white p-5">
            <h2 id="visibility-title" className="text-lg font-bold">
              Who can see your profile
            </h2>
            <p className="mt-1 text-sm text-muted">Now: {VISIBILITY_LABELS[profile.visibility]}</p>
            <form action={visibilityAction} className="mt-3 grid gap-3">
              <Radio
                name="visibility"
                legend="Visibility"
                options={(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => [v, VISIBILITY_LABELS[v]] as const)}
                defaultValue={profile.visibility}
                hint={VISIBILITY_HINTS[profile.visibility]}
              />
              <SubmitButton variant="secondary" pendingLabel="Saving…">
                Save visibility
              </SubmitButton>
            </form>
            <Link
              href={href("profiles.public", { handle: profile.handle })}
              className="mt-4 inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-2"
            >
              View your public profile
            </Link>
            <p className="text-sm text-muted">Shows exactly what others see. Contact details stay hidden unless you show them in privacy settings.</p>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
