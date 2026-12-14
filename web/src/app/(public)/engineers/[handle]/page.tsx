import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";
import { SkillTag } from "@/components/forms/Chip";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { CurrentUser } from "@/contracts/auth";
import { hasCapability } from "@/contracts/plans";
import { VISIBILITY_LABELS, type EngineerProfile, type Experience } from "@/contracts/profiles";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney } from "@/lib/format";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { params: Promise<{ handle: string }> };

/** The profile as this viewer may see it, once per request. Null: no such profile, or not for this viewer. */
const loadProfile = cache(async (handle: string): Promise<{ profile: EngineerProfile | null; user: CurrentUser | null }> => {
  const user = await getCurrentUser();
  return { profile: await (await getServices()).profiles.getPublic(handle, user), user };
});

async function profileOr404({ params }: Props) {
  const { profile, user } = await loadProfile((await params).handle);
  // 404, never 403: a profile the viewer may not see looks exactly like one that does not exist.
  if (!profile) notFound();
  return { profile, user };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { profile: p } = await profileOr404(props);
  const title = p.headline ? `${p.name}, ${p.headline}` : p.name;
  const description = [p.headline, p.location, p.discipline && `${p.discipline} engineering`].filter(Boolean).join(" · ") || `${p.name} on Engineers Co`;
  if (p.visibility !== "public") return { title, description, robots: { index: false, follow: false } };
  return { title, description, alternates: { canonical: href("profiles.public", { handle: p.handle }) } };
}

/** An http(s) URL, or null: profile links are user input and never become javascript: links. */
function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

function year(iso: string): string {
  return formatDate(iso).split(" ").at(-1) ?? "";
}

function period(e: Experience): string {
  return `${year(e.start)} to ${e.end ? year(e.end) : "now"}`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-6">
      <h2 className="mb-3 text-[22px] font-bold">{title}</h2>
      {children}
    </section>
  );
}

/**
 * What a viewer may do from here: "contact" needs a verified company whose plan has
 * can_message_candidates and a sub-role other than viewer; other verified employers may "view" the
 * candidate page (M10); everyone else gets nothing. Capabilities, never plan names.
 */
function employerAction(u: CurrentUser | null): "contact" | "view" | null {
  if (!u || u.role !== "employer" || u.company?.verified !== true) return null;
  if (u.companyRole && u.companyRole !== "viewer" && hasCapability(u.company.capabilities, "can_message_candidates")) return "contact";
  return "view";
}

/**
 * P09 public profile. The service has already filtered it for this viewer: hidden fields are
 * absent, so this page renders whatever is present and nothing else.
 */
export default async function ProfilePage(props: Props) {
  const { profile: p, user } = await profileOr404(props);
  const isOwner = p.ownedByViewer === true;
  const action = employerAction(user);
  const facts: [string, string][] = [];
  if (p.discipline) facts.push(["Discipline", p.subDiscipline ? `${p.discipline}, ${p.subDiscipline}` : p.discipline]);
  if (p.yearsExperience !== null) facts.push(["Experience", `${p.yearsExperience} year${p.yearsExperience === 1 ? "" : "s"}`]);
  if (p.availability) facts.push(["Availability", p.availability]);
  if (p.expectedSalary) facts.push(["Expected salary", `${formatMoney(p.expectedSalary)} / month`]);
  const hasContact = p.email !== undefined || p.phone !== undefined;

  return (
    <div className="mx-auto w-full max-w-[1000px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      {isOwner && (
        <p className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-btn bg-sand px-4 py-3 text-sm">
          <span>
            {p.visibility === "hidden"
              ? "Only you can see this profile."
              : `This is how your profile looks to others. Who can see it: ${VISIBILITY_LABELS[p.visibility].toLowerCase()}.`}
          </span>
          <Link href={href("profiles.settings", { tab: "privacy" })} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
            Change who can see it
          </Link>
        </p>
      )}

      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar name={p.name} url={p.avatarUrl} size={64} decorative />
        <div className="min-w-0 flex-1">
          <h1 className="text-[30px] font-extrabold leading-tight md:text-[38px]">{p.name}</h1>
          {p.headline && <p className="mt-1 text-lg">{p.headline}</p>}
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-muted">
            {p.location && (
              <span className="inline-flex items-center gap-1.5">
                <Icon name="pin" className="!h-[18px] !w-[18px]" />
                {p.location}
              </span>
            )}
            {p.registration?.verified && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-success">
                <Icon name="shield" className="!h-[18px] !w-[18px]" />
                {p.registration.body} registered
              </span>
            )}
          </p>
        </div>
        {action === "contact" && (
          <Button href={href("employers.candidate", { handle: p.handle })} icon="msg">
            Contact {p.name.split(" ")[0]}
          </Button>
        )}
        {action === "view" && (
          <Button href={href("employers.candidate", { handle: p.handle })} variant="secondary">
            View candidate
          </Button>
        )}
      </header>

      {facts.length > 0 && (
        <dl className="mt-6 flex flex-wrap gap-3">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-[14px] bg-sand px-[18px] py-3 text-[13px] text-muted">
              <dt>{label}</dt>
              <dd className="text-base font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-8 grid gap-8">
        {p.bio && (
          <Section title="About">
            <p className="whitespace-pre-line text-[#3d372f]">{p.bio}</p>
          </Section>
        )}

        {hasContact && (
          <Section title="Contact details">
            <ul className="grid gap-1">
              {p.email !== undefined && (
                <li>
                  <a href={`mailto:${p.email}`} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-2">
                    {p.email}
                  </a>
                </li>
              )}
              {p.phone !== undefined && (
                <li>
                  <a href={`tel:${p.phone}`} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-2">
                    {p.phone}
                  </a>
                </li>
              )}
            </ul>
          </Section>
        )}

        {p.experiences.length > 0 && (
          <Section title="Experience">
            <ol className="grid gap-5">
              {p.experiences.map((e, i) => (
                <li key={i}>
                  <h3 className="font-bold">{e.title}</h3>
                  <p className="text-sm text-muted">
                    {[e.employer, e.location, period(e)].filter(Boolean).join(" · ")}
                  </p>
                  {e.summary && <p className="mt-1 text-[#3d372f]">{e.summary}</p>}
                </li>
              ))}
            </ol>
          </Section>
        )}

        {(p.skills.length > 0 || p.software.length > 0) && (
          <Section title="Skills and software">
            <ul aria-label="Skills and software" className="flex flex-wrap gap-2">
              {[...p.skills, ...p.software].map((s) => (
                <li key={s}>
                  <SkillTag>{s}</SkillTag>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(p.registration || p.certifications.length > 0) && (
          <Section title="Registration and certificates">
            <ul className="grid gap-2">
              {p.registration && (
                <li>
                  <b className="font-semibold">{p.registration.body}</b> registration {p.registration.number}
                  <span className="text-sm text-muted">{p.registration.verified ? " · checked by Engineers Co" : " · not yet checked"}</span>
                </li>
              )}
              {p.certifications.map((c, i) => (
                <li key={i}>
                  <b className="font-semibold">{c.name}</b>, {c.issuer}
                  {c.year !== null && `, ${c.year}`}
                  {c.verified && <span className="text-sm text-muted"> · checked by Engineers Co</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {p.education.length > 0 && (
          <Section title="Education">
            <ul className="grid gap-2">
              {p.education.map((e, i) => (
                <li key={i}>
                  <b className="font-semibold">
                    {e.qualification}
                    {e.field && ` ${e.field}`}
                  </b>
                  <span className="text-muted">
                    {" "}
                    · {e.institution}
                    {e.year !== null && `, ${e.year}`}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {p.portfolio.length > 0 && (
          <Section title="Portfolio">
            <ul className="grid gap-4">
              {p.portfolio.map((item, i) => {
                const url = safeUrl(item.url);
                return (
                  <li key={i}>
                    <h3 className="font-bold">
                      {url ? (
                        <a href={url} rel="nofollow noopener noreferrer ugc" className="inline-flex min-h-11 items-center underline underline-offset-2">
                          {item.title}
                        </a>
                      ) : (
                        item.title
                      )}
                    </h3>
                    {item.description && <p className="text-[#3d372f]">{item.description}</p>}
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}
