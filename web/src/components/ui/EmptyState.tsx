import { Button, type ButtonVariant } from "./Button";
import { Icon, type IconName } from "./Icon";

type Props = {
  title: string;
  text: string;
  icon?: IconName;
  action?: { label: string; href: string; variant?: ButtonVariant };
  /** Heading level for the title; default h3 (inside a page section). */
  level?: 2 | 3;
};

export function EmptyState({ title, text, icon = "inbox", action, level = 3 }: Props) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line bg-white px-6 py-12 text-center">
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-sand text-muted">
        <Icon name={icon} />
      </span>
      <H className="text-lg font-bold">{title}</H>
      <p className="mt-1 max-w-[42ch] text-muted">{text}</p>
      {action && (
        <div className="mt-5">
          <Button href={action.href} variant={action.variant ?? "secondary"}>
            {action.label}
          </Button>
        </div>
      )}
    </div>
  );
}
