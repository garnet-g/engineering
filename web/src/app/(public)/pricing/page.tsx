import type { Metadata } from "next";
import { PriceCard } from "@/components/cards/PriceCard";
import { Icon } from "@/components/ui/Icon";
import type { CurrentUser } from "@/contracts/auth";
import { hasCapability, type Capability, type Plan } from "@/contracts/plans";
import { getCurrentUser } from "@/lib/auth/current-user";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Plans for employers hiring engineers, and Premium for engineers. Applying is always free.",
  alternates: { canonical: href("billing.pricing") },
};

/** Employer capabilities compared in the table. Rows follow capabilities, never plan names. */
const COMPARED: [Capability, string][] = [
  ["can_feature_jobs", "Featured listings"],
  ["can_message_candidates", "Message candidates"],
  ["can_search_candidates", "CV database search"],
];

const FAQ: [string, string][] = [
  ["Is it free for engineers?", "Yes. Applying, saving jobs and email job alerts are free. Premium adds a profile boost, early access to new jobs and SMS alerts."],
  ["How do I pay?", "Payment is handled by our payments provider. You can pay by M-Pesa or Visa card there."],
  ["Do I need to be verified to post a job?", "You can register and draft jobs straight away. A job goes live once we have verified your company."],
  ["What does pay per post include?", "One live job for 30 days, with the applicant pipeline to review everyone who applies."],
];

/** The plan the viewer is on now, for the "Your plan" label (identifies, never gates). */
function isCurrent(plan: Plan, user: CurrentUser | null): boolean {
  if (!user) return false;
  if (plan.audience === "engineer") return user.role === "engineer" && user.plan === plan.code;
  return user.role === "employer" && user.company?.plan === plan.code;
}

/** P10. Upgrades link to the billing service's checkout; this app never takes money. */
export default async function PricingPage() {
  const [plans, user] = await Promise.all([(await getServices()).plans.plans(), getCurrentUser()]);
  const employer = plans.filter((p) => p.audience === "employer");
  const engineer = plans.filter((p) => p.audience === "engineer");
  const freeAction = user
    ? { label: "Browse jobs", href: href("jobs.list") }
    : { label: "Create a free account", href: href("auth.register_engineer") };

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <h1 className="text-[32px] font-extrabold leading-tight md:text-[44px]">Plans and pricing</h1>
      <p className="mt-3 max-w-[60ch] text-lg text-muted">
        Hire engineers with a plan that fits how often you post. For engineers, applying is always free.
      </p>

      <section aria-labelledby="employers-title" className="mt-10">
        <h2 id="employers-title" className="text-2xl font-bold md:text-[30px]">
          For employers
        </h2>
        <ul role="list" className="mt-5 grid gap-5 md:grid-cols-3">
          {employer.map((p) => (
            <li key={p.code} className="grid">
              <PriceCard plan={p} current={isCurrent(p, user)} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="compare-title" className="mt-12">
        <h2 id="compare-title" className="text-xl font-bold">
          Compare employer plans
        </h2>
        <div className="mt-4 overflow-x-auto rounded-card border border-line bg-white">
          <table className="w-full min-w-[320px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <td className="p-3 sm:p-4" />
                {employer.map((p) => (
                  <th key={p.code} scope="col" className="p-3 font-semibold sm:p-4">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARED.map(([cap, label]) => (
                <tr key={cap} className="border-b border-line last:border-0">
                  <th scope="row" className="p-3 font-medium sm:p-4">
                    {label}
                  </th>
                  {employer.map((p) => (
                    <td key={p.code} className="p-3 sm:p-4">
                      {hasCapability(p.capabilities, cap) ? (
                        <>
                          <Icon name="check" className="text-success" />
                          <span className="sr-only">Included</span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true" className="text-muted">
                            –
                          </span>
                          <span className="sr-only">Not included</span>
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="engineers-title" className="mt-12">
        <h2 id="engineers-title" className="text-2xl font-bold md:text-[30px]">
          For engineers
        </h2>
        <ul role="list" className="mt-5 grid max-w-[820px] gap-5 md:grid-cols-2">
          {engineer.map((p) => (
            <li key={p.code} className="grid">
              <PriceCard plan={p} current={isCurrent(p, user)} action={p.price.amount === 0 ? freeAction : undefined} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq-title" className="mt-12 max-w-[760px]">
        <h2 id="faq-title" className="text-2xl font-bold md:text-[30px]">
          Questions
        </h2>
        <div className="mt-4 grid gap-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-card border border-line bg-white px-5">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <Icon name="down" className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="pb-4 text-[#3d372f]">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
