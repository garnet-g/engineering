import type { Money } from "@/contracts/core";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { formatMoney } from "@/lib/format";
import { href } from "@/lib/routes";

/** The fields of `Plan` (Task 6) a price card needs. */
export type PriceCardPlan = { code: string; name: string; price: Money; period: "month" | "job" | null; features: string[] };

type Props = {
  plan: PriceCardPlan;
  /** The signed-in user's current plan: shows a label instead of the button. */
  current?: boolean;
  /** Override the call to action (e.g. "Create a free account" for the free plan). */
  action?: { label: string; href: string };
};

/** A plan on the pricing page. Upgrades link to the billing service's checkout; this app never takes money. */
export function PriceCard({ plan, current = false, action }: Props) {
  const free = plan.price.amount === 0;
  const cta = action ?? { label: `Choose ${plan.name}`, href: href("billing.checkout", { plan: plan.code }) };
  return (
    <article className={cx("flex flex-col rounded-card border bg-white p-6 shadow-card", current ? "border-ink" : "border-line")}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-xl font-bold">{plan.name}</h3>
        {current && <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold">Your plan</span>}
      </div>
      <p className="mt-3 font-heading text-[28px] font-extrabold leading-tight">
        {free ? "Free" : formatMoney(plan.price)}
        {!free && plan.period && <span className="font-body text-[15px] font-medium text-muted"> / {plan.period}</span>}
      </p>
      <ul className="mt-5 grid gap-2.5 text-[15px]">
        {plan.features.map((f) => (
          <li key={f} className="flex gap-2.5">
            <Icon name="check" className="mt-0.5 text-success" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      {!current && (
        <div className="mt-auto pt-6">
          <Button href={cta.href} variant={free ? "secondary" : "primary"} className="w-full">
            {cta.label}
          </Button>
        </div>
      )}
    </article>
  );
}
