import { cx } from "@/lib/cx";

/** A grey placeholder block. Pair a group of them with one visually hidden "Loading" status. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx("block animate-pulse rounded-btn bg-line/70", className)} />;
}

/** Placeholder shaped like a JobCard. */
export function JobCardSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="aspect-[4/3] !rounded-card" />
      <Skeleton className="mt-3 h-5 w-4/5" />
      <Skeleton className="mt-2 h-4 w-1/2" />
      <Skeleton className="mt-2 h-4 w-2/3" />
    </div>
  );
}
