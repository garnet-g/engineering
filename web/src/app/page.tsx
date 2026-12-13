import Link from "next/link";

// Static Demo A home shell. Replaced by the real home page in Task 4.
const disciplines = ["Civil", "Electrical", "Mechanical", "Software"];

function Logo() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label="Engineers Co home">
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#e4581b" />
        <path d="M11 9v14M11 9h12M11 16h8M11 23h12" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
      <span className="font-heading text-lg font-bold">Engineers Co</span>
    </Link>
  );
}

export default function Home() {
  return (
    <>
      <header className="border-b border-line bg-bg">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-2">
          <Logo />
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-1 text-sm font-medium">
            <Link href="/jobs" className="flex min-h-11 items-center px-3">Browse jobs</Link>
            <Link href="/employers" className="flex min-h-11 items-center px-3">For employers</Link>
            <Link href="/employer/jobs/new" className="flex min-h-11 items-center rounded-btn border border-line px-4">Post a job</Link>
            <Link href="/login" className="flex min-h-11 items-center px-3">Log in</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-sand">
          <div className="mx-auto max-w-6xl px-5 py-12 md:py-20">
            <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-5xl">
              Engineering jobs in Kenya and across Africa.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted">
              Roles for civil, electrical, mechanical and software engineers, from employers we have checked.
            </p>
            <form
              method="get"
              action="/jobs"
              className="mt-8 flex max-w-3xl flex-col gap-2 rounded-card bg-white p-2 shadow-card md:flex-row md:items-center md:rounded-full"
            >
              <label className="flex flex-1 flex-col px-4 py-2">
                <span className="text-xs font-semibold">What</span>
                <input
                  name="q"
                  type="search"
                  placeholder="Role, skill or software, e.g. Civil 3D"
                  className="min-h-6 bg-transparent text-base placeholder:text-muted focus:outline-none"
                />
              </label>
              <button
                type="submit"
                className="min-h-12 rounded-btn bg-accent-dark px-6 font-semibold text-white md:rounded-full"
              >
                Search
              </button>
            </form>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="disc-h">
          <h2 id="disc-h" className="text-2xl font-bold">Browse by discipline</h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {disciplines.map((d) => (
              <li key={d}>
                <Link
                  href={`/jobs?discipline=${d.toLowerCase()}`}
                  className="flex min-h-11 items-center rounded-full border border-line bg-white px-5 font-medium"
                >
                  {d}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-line bg-sand">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm md:grid-cols-4">
          <div>
            <b className="block font-heading text-base">Engineers Co</b>
            <span className="text-muted">Jobs for engineers in Kenya and across Africa.</span>
          </div>
          <div>
            <b className="block">Engineers</b>
            <Link href="/jobs" className="block py-2">Browse jobs</Link>
          </div>
          <div>
            <b className="block">Employers</b>
            <Link href="/pricing" className="block py-2">Pricing</Link>
          </div>
          <div>
            <b className="block">Company</b>
            <Link href="/about" className="block py-2">About</Link>
            <Link href="/privacy" className="block py-2">Privacy</Link>
            <Link href="/terms" className="block py-2">Terms</Link>
          </div>
        </div>
      </footer>
    </>
  );
}
