import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Plan } from "@/contracts/plans";
import { formatMoney } from "@/lib/format";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { params: Promise<{ plan: string }> };

/** A paid plan with this exact code, or 404 (unknown codes and the free plan have no checkout). */
async function paidPlan({ params }: Props): Promise<Plan> {
  const { plan: code } = await params;
  const plan = (await (await getServices()).plans.plans()).find((p) => p.code === code);
  if (!plan || plan.price.amount === 0) notFound();
  return plan;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const plan = await paidPlan(props);
  return { title: `Checkout: ${plan.name}`, robots: { index: false, follow: false } };
}

/**
 * Stub for the billing service's checkout, so upgrade links never 404. Payments (M-Pesa, Visa),
 * subscriptions and invoices belong to the payments developer; nothing here takes money.
 */
export default async function CheckoutPage(props: Props) {
  const plan = await paidPlan(props);
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
      <div className="mx-auto my-10 max-w-[560px] rounded-card border border-line bg-white p-6 sm:my-16 sm:p-8">
        <p className="text-sm font-semibold text-muted">Checkout</p>
        <h1 className="mt-2 text-[28px] font-extrabold leading-tight">{plan.name}</h1>
        <p className="mt-1 font-heading text-xl font-bold">
          {formatMoney(plan.price)}
          {plan.period && <span className="font-body text-[15px] font-medium text-muted"> / {plan.period}</span>}
        </p>
        <p className="mt-5 flex gap-3 rounded-btn bg-sand px-4 py-3">
          <Icon name="info" className="mt-0.5 shrink-0" />
          <span>Payments are handled by the billing service. You can pay by M-Pesa or Visa there; Engineers Co never takes your card or M-Pesa details.</span>
        </p>
        <div className="mt-6">
          <Button href={href("billing.pricing")} variant="secondary">
            Back to pricing
          </Button>
        </div>
      </div>
    </div>
  );
}
