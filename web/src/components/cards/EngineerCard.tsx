import Link from "next/link";
import { SkillTag } from "@/components/forms/Chip";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { href } from "@/lib/routes";
import { ROW_CARD, STRETCHED } from "./CompanyCard";

/** The fields of an engineer profile summary a card needs. */
export type EngineerCardData = {
  handle: string;
  name: string;
  headline: string | null;
  discipline: string | null;
  location: string | null;
  avatarUrl: string | null;
  skills: string[];
  registration: { body: string; verified: boolean } | null;
};

export function EngineerCard({ engineer }: { engineer: EngineerCardData }) {
  const skills = engineer.skills;
  const sub = [engineer.discipline, engineer.location].filter(Boolean).join(" · ");
  return (
    <article className={`${ROW_CARD} !items-start`}>
      <Avatar name={engineer.name} url={engineer.avatarUrl} size={48} decorative />
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-bold leading-tight">
          <Link href={href("profiles.public", { handle: engineer.handle })} className={STRETCHED}>
            {engineer.name}
          </Link>
        </h3>
        {engineer.headline && <p className="text-sm">{engineer.headline}</p>}
        {sub && <p className="text-sm text-muted">{sub}</p>}
        {engineer.registration?.verified && (
          <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-success">
            <Icon name="shield" className="!h-4 !w-4" />
            {engineer.registration.body} registered
          </p>
        )}
        {skills.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills">
            {skills.slice(0, 4).map((s) => (
              <li key={s}>
                <SkillTag>{s}</SkillTag>
              </li>
            ))}
            {skills.length > 4 && (
              <li>
                <SkillTag muted>+{skills.length - 4} more</SkillTag>
              </li>
            )}
          </ul>
        )}
      </div>
    </article>
  );
}
