import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<ButtonVariant, string> = {
  // White on accent (#e4581b) fails AA; primary fills use accent dark.
  primary: "bg-accent-dark text-white hover:bg-accent-deep",
  secondary: "border border-ink bg-white text-ink hover:bg-sand",
  ghost: "text-ink hover:bg-sand",
  danger: "bg-danger text-white hover:bg-danger-deep",
};

/** Class list shared by Button, SubmitButton and the Modal trigger. */
export function buttonClasses(variant: ButtonVariant = "primary", size: "md" | "sm" = "md", extra?: string): string {
  return cx(
    "inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-btn font-semibold no-underline",
    "transition-[transform,background-color,border-color] duration-150 active:scale-[.97]",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
    "aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:active:scale-100",
    size === "sm" ? "px-4 text-sm" : "px-5",
    VARIANTS[variant],
    extra,
  );
}

type Common = { variant?: ButtonVariant; size?: "md" | "sm"; icon?: IconName; children: ReactNode };
type AsButton = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { href?: undefined };
/** With href: a link. Anchor attributes (target, rel, onClick, data-*, aria-*) are forwarded. */
type AsLink = Common & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "href"> & { href: string; disabled?: boolean };

export function Button(props: AsButton | AsLink) {
  const cls = buttonClasses(props.variant ?? "primary", props.size ?? "md", props.className);
  const inner = (
    <>
      {props.icon && <Icon name={props.icon} />}
      {props.children}
    </>
  );
  if (props.href !== undefined) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- strip non-anchor props
    const { variant, size, icon, children, className, href, disabled, ...anchor } = props;
    if (disabled) {
      return (
        <a role="link" aria-disabled="true" className={cls} id={anchor.id}>
          {inner}
        </a>
      );
    }
    return (
      <Link href={href} {...anchor} className={cls}>
        {inner}
      </Link>
    );
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- strip non-button props
  const { variant, size, icon, children, className, href, type, ...button } = props;
  return (
    <button type={type ?? "button"} {...button} className={cls}>
      {inner}
    </button>
  );
}
