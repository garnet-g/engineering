/**
 * Polite live region with the result count: "14 jobs found · page 1 of 2". It stays mounted across
 * client navigations (same place in the tree), so screen readers hear the new count after a filter change.
 */
export function ResultsAnnouncer({ total, page, pages }: { total: number; page: number; pages: number }) {
  const count = total === 0 ? "No jobs found" : `${total} job${total === 1 ? "" : "s"} found`;
  return (
    <p id="results-count" role="status" aria-live="polite" className="text-sm text-muted">
      {count}
      {pages > 1 && ` · page ${page} of ${pages}`}
    </p>
  );
}
