import type { ReactNode } from "react";

/**
 * The body of an error page (403, 404, 429, 500, maintenance): a small "Error 404" line, a plain
 * heading, what to do next, and the actions. Pages put it inside the public shell.
 */
export function ErrorPanel({ code, title, children, actions }: { code: string; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
      <div className="mx-auto my-10 max-w-[560px] rounded-card border border-line bg-white p-6 text-center sm:my-16 sm:p-8">
        <p className="text-sm font-semibold text-muted">{code}</p>
        <h1 className="mt-2 text-[28px] font-extrabold leading-tight">{title}</h1>
        <div className="mt-3 text-muted">{children}</div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">{actions}</div>
      </div>
    </div>
  );
}
