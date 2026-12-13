import { initials } from "@/lib/format";
import { cx } from "@/lib/cx";

type Props = {
  name: string;
  url?: string | null;
  size?: 36 | 48 | 64;
  /** Inside a control that is already named (e.g. the account button): hide from assistive tech. */
  decorative?: boolean;
  className?: string;
};

const SIZES = { 36: "h-9 w-9 text-[13px]", 48: "h-12 w-12 text-[17px]", 64: "h-16 w-16 text-[23px]" } as const;

export function Avatar({ name, url, size = 36, decorative = false, className }: Props) {
  const a11y = decorative ? { "aria-hidden": true as const } : url ? {} : { role: "img", "aria-label": name };
  return (
    <span
      className={cx("inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-teal font-bold text-white", SIZES[size], className)}
      {...a11y}
    >
      {url ? (
        // Avatars are signed URLs from the document store; next/image would need every host configured.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={decorative ? "" : name} width={size} height={size} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
