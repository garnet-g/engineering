import Link from "next/link";
import { Fragment } from "react";
import { hasNext, hasPrev, pageCount, type Page } from "@/contracts/core";
import { Icon } from "./Icon";

const CELL = "inline-grid min-h-11 min-w-11 place-items-center rounded-full px-3 text-sm font-medium";

/** Numbered pager: first, neighbours of the current page, last. Renders nothing for one page. */
export function Pagination({ page, hrefFor }: { page: Page<unknown>; hrefFor: (n: number) => string }) {
  const pages = pageCount(page);
  if (pages <= 1) return null;
  const current = Math.min(Math.max(1, page.page), pages);
  const nums = [...new Set([1, current - 1, current, current + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);

  return (
    <nav aria-label="Pagination" className="mt-10">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {hasPrev(page) ? (
          <Link href={hrefFor(current - 1)} rel="prev" className={`${CELL} hover:bg-sand`}>
            <Icon name="back" />
            <span className="sr-only">Previous page</span>
          </Link>
        ) : (
          <span aria-disabled="true" className={`${CELL} text-muted opacity-50`}>
            <Icon name="back" />
            <span className="sr-only">Previous page</span>
          </span>
        )}
        {nums.map((n, i) => (
          <Fragment key={n}>
            {i > 0 && n - nums[i - 1]! > 1 && (
              <span aria-hidden="true" className={`${CELL} text-muted`}>
                …
              </span>
            )}
            {n === current ? (
              <span aria-current="page" className={`${CELL} bg-ink text-white`}>
                <span className="sr-only">{`Page ${n}`}</span>
                <span aria-hidden="true">{n}</span>
              </span>
            ) : (
              <Link href={hrefFor(n)} aria-label={`Page ${n}`} className={`${CELL} hover:bg-sand`}>
                {n}
              </Link>
            )}
          </Fragment>
        ))}
        {hasNext(page) ? (
          <Link href={hrefFor(current + 1)} rel="next" className={`${CELL} hover:bg-sand`}>
            <Icon name="next" />
            <span className="sr-only">Next page</span>
          </Link>
        ) : (
          <span aria-disabled="true" className={`${CELL} text-muted opacity-50`}>
            <Icon name="next" />
            <span className="sr-only">Next page</span>
          </span>
        )}
      </div>
    </nav>
  );
}
