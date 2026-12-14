import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Stepper } from "@/components/forms/Stepper";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { Icon } from "@/components/ui/Icon";
import { idleForm } from "@/contracts/core";
import { isProfileStep, PROFILE_STEPS } from "@/contracts/profiles";
import { STEP_INFO, stepValues } from "@/features/profile/fields";
import { StepForm } from "@/features/profile/StepForm";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { params: Promise<{ step: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { step } = await params;
  return { title: isProfileStep(step) ? `Profile: ${STEP_INFO[step].title}` : "Not found", robots: { index: false, follow: false } };
}

/** E03 one builder step. An unknown step is a 404. */
export default async function ProfileStepPage({ params }: Props) {
  const user = await requireRole("engineer");
  const { step } = await params;
  if (!isProfileStep(step)) notFound();
  const profile = await (await getServices()).profiles.getOwn(user.id);
  const steps = PROFILE_STEPS.map((s) => ({ key: s, label: STEP_INFO[s].title, href: href("profiles.edit_step", { step: s }) }));

  return (
    <AppShell user={user} nav={engineerNav(user)} title={`Profile: ${STEP_INFO[step].title}`}>
      <Link href={href("profiles.overview")} className="-mt-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-btn pr-2 text-sm font-semibold hover:underline">
        <Icon name="back" />
        All sections
      </Link>
      <div className="mb-5">
        <Stepper steps={steps} current={step} label="Profile sections" />
      </div>
      <StepForm step={step} initial={{ ...idleForm(stepValues(step, profile)), completeness: profile.completeness }} />
    </AppShell>
  );
}
