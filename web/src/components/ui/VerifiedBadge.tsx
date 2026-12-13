import { Icon } from "./Icon";

/** "Verified employer" with a shield, or a quiet "Verification pending". */
export function VerifiedBadge({ verified, label = "Verified employer" }: { verified: boolean; label?: string }) {
  if (verified) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-success">
        <Icon name="shield" className="!h-4 !w-4" />
        {label}
      </span>
    );
  }
  return <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">Verification pending</span>;
}
