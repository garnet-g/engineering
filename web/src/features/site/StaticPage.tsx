import type { ReactNode } from "react";

/** A plain content page: heading, a lead line, then sections. Used by about, terms, privacy and help. */
export function StaticPage({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <h1 className="text-[32px] font-extrabold leading-tight md:text-[40px]">{title}</h1>
      <p className="mt-3 text-lg text-muted">{lead}</p>
      <div className="mt-8 grid gap-8">{children}</div>
    </div>
  );
}

/** One titled section. `id` makes it linkable (the footer's Verification link uses /help#verification). */
export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="scroll-mt-24">
      <h2 id={id ? `${id}-title` : undefined} className="text-[22px] font-bold">
        {title}
      </h2>
      <div className="mt-2 grid gap-3 text-[#3d372f] [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-1.5 [&_ul]:pl-5">{children}</div>
    </section>
  );
}
