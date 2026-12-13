import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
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

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  icon?: IconName;
  /** Renders a link instead of a button. */
  href?: string;
  children: ReactNode;
};

export function Button({ variant = "primary", size = "md", icon, href, className, children, type, disabled, ...rest }: Props) {
  const cls = buttonClasses(variant, size, className);
  const inner = (
    <>
      {icon && <Icon name={icon} />}
      {children}
    </>
  );
  if (href !== undefined) {
    if (disabled) {
      return (
        <a role="link" aria-disabled="true" className={cls}>
          {inner}
        </a>
      );
    }
    return (
      <Link href={href} className={cls} id={rest.id} aria-label={rest["aria-label"]}>
        {inner}
      </Link>
    );
  }
  return (
    <button type={type ?? "button"} className={cls} disabled={disabled} {...rest}>
      {inner}
    </button>
  );
}
