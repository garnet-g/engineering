import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { href } from "@/lib/routes";

// Demo A home shell. Task 4 replaces it with the real home page (latest roles, places, employers).
const DISCIPLINES: { slug: string; label: string; icon: IconName }[] = [
  { slug: "civil", label: "Civil", icon: "c-civil" },
  { slug: "electrical", label: "Electrical", icon: "c-elec" },
  { slug: "mechanical", label: "Mechanical", icon: "c-mech" },
  { slug: "software", label: "Software", icon: "c-soft" },
];

const FIELD =
  "block min-w-0 cursor-text rounded-2xl px-[18px] py-3 hover:bg-sand focus-within:outline focus-within:outline-[3px] focus-within:-outline-offset-[3px] focus-within:outline-teal md:rounded-full md:px-6 md:py-2.5";
const CONTROL = "min-h-6 w-full min-w-0 border-0 bg-transparent p-0 text-[15px] text-ink outline-none placeholder:text-muted";

export default function Home() {
  return (
    <>
      <section className="pb-6 pt-8 md:pb-10 md:pt-16">
        <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
          <h1 className="max-w-[18ch] text-[clamp(34px,5.5vw,60px)] font-extrabold leading-[1.05]">
            Engineering jobs in Kenya and across Africa.
          </h1>
          <p className="mb-8 mt-4 max-w-[46ch] text-lg text-muted md:text-[19px]">
            Roles for civil, electrical, mechanical and software engineers, from employers we have checked.
          </p>
          <form
            method="get"
            action={href("jobs.list")}
            role="search"
            className="grid max-w-[920px] grid-cols-1 rounded-3xl border border-line bg-white p-1.5 shadow-card md:grid-cols-[1.4fr_1fr_1fr_auto] md:rounded-full md:p-2"
          >
            <label className={FIELD}>
              <span className="block text-xs font-semibold tracking-[.02em]">What</span>
              <input name="q" type="search" placeholder="Role, skill or software, e.g. Civil 3D" className={CONTROL} />
            </label>
            <label className={`${FIELD} rounded-none border-t border-line md:border-l md:border-t-0`}>
              <span className="block text-xs font-semibold tracking-[.02em]">Where</span>
              <input name="location" placeholder="Nairobi, Mombasa, Remote" className={CONTROL} />
            </label>
            <label className={`${FIELD} rounded-none border-t border-line md:border-l md:border-t-0`}>
              <span className="block text-xs font-semibold tracking-[.02em]">Discipline</span>
              <select name="discipline" defaultValue="" className={`${CONTROL} cursor-pointer`}>
                <option value="">Any</option>
                {DISCIPLINES.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" icon="search" className="mt-1.5 rounded-2xl py-3.5 text-base md:mt-0 md:rounded-full md:px-7">
              Search
            </Button>
          </form>
        </div>
      </section>

      <section aria-labelledby="disc-h" className="mx-auto w-full max-w-[1240px] px-4 pb-4 sm:px-6">
        <h2 id="disc-h" className="sr-only">
          Browse by discipline
        </h2>
        <ul className="no-scrollbar flex gap-6 overflow-x-auto border-b border-line pt-5 md:gap-[34px]">
          {DISCIPLINES.map((d) => (
            <li key={d.slug} className="shrink-0">
              <Link
                href={href("jobs.by_discipline", { discipline: d.slug })}
                className="flex min-h-11 min-w-11 flex-col items-center gap-2 whitespace-nowrap border-b-2 border-transparent pb-3 text-[13px] font-medium text-muted transition-colors hover:border-ink hover:text-ink"
              >
                <Icon name={d.icon} className="!h-[26px] !w-[26px]" />
                {d.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
        <div className="my-14 flex flex-col items-start justify-between gap-4 rounded-card bg-sand px-7 py-5 font-medium md:flex-row md:items-center">
          <span>Hiring engineers? Post a role and reach them directly.</span>
          <Button href={href("jobs.post_new")} variant="secondary">
            Post a job
          </Button>
        </div>
      </div>
    </>
  );
}
