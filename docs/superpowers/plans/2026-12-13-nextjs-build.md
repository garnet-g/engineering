# Engineers Co Frontend (Next.js) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete Engineers Co frontend (about 60 pages, 9 emails) as a Next.js App Router app in `web/` that runs entirely on in-process mock services, with a typed service contract and REST endpoint table the backend developer implements.

**Architecture:** Server components render every page from `getServices()`, which returns either in-process mock services (in-memory store, fixtures ported from the Flask reference) or http services calling `API_BASE_URL`. Forms are Server Actions with zod and `useActionState`; client components are small islands. A sealed `iron-session` cookie, a Node-runtime middleware and per-page guards enforce roles.

**Tech Stack:** Node 24, npm 11 (Windows dev), Next.js 15.5.x, React 19, TypeScript strict, Tailwind CSS 3.4, next/font/local, zod, iron-session, @react-email/components, Vitest + React Testing Library + jsdom, Playwright + @axe-core/playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-nextjs-frontend-design.md` (the delta, "the delta") on top of `docs/superpowers/specs/2026-12-12-frontend-design.md` ("the base spec"). Visual reference: `design/demo-a-warm.html`. Finished-behaviour reference: `frontend/` on this branch (read, never modify).

## Global Constraints

- Next.js 15.5.x App Router, React 19, TypeScript `strict` + `noUncheckedIndexedAccess`; Tailwind CSS 3.4; no component library; server components by default, `"use client"` only for the islands listed in delta section 3. Fonts (Bricolage Grotesque headings, DM Sans body) are self-hosted woff2, latin subset, via `next/font/local`. No third-party scripts, fonts or analytics.
- Windows dev machine, Node 24, npm 11: every npm script is cross-platform (Node `.mjs` scripts, no shell-only syntax). `npm run dev` serves on port 3000.
- Budgets: public pages first-load JS at most 130 KB gzip, app and admin pages at most 170 KB, CSS at most 40 KB gzip; LCP under 2.5 s on throttled 4G. `scripts/check-budgets.mjs` enforces the size part.
- WCAG 2.1 AA, visible focus, keyboard use of menus and modals, touch targets at least 44 by 44 px, honour `prefers-reduced-motion`.
- Colour tokens: ink `#1d1a16`, background `#fffdf9`, sand `#f7f1e8`, line `#e9e2d8`, accent `#e4581b`, accent dark `#c4460f`, teal `#0f5b5c`, success `#1f7a4d`. Card radius 20, button radius 12. Plus the remaining tokens ported verbatim from `frontend/tailwind.config.js`. Primary button fill and active-tab text use accent dark.
- Session cookie `ec_session` HttpOnly, SameSite=Lax, Secure outside development and test. Logout is POST. `next` is honoured only for relative paths on this site (via `safeNext`). No tokens in local storage. No `NEXT_PUBLIC_` environment variables.
- One role per account. Roles: `engineer`, `employer`, `admin`, `partner`. Employer sub-roles: `owner`, `recruiter`, `viewer`. Admin permissions: `verify`, `moderate`, `users`, `content`, `audit`.
- Payments, billing, checkout, invoices and the payment gateway (M-Pesa, Visa) are out of scope and owned by the payments developer; no Stripe. The only billing code is `/pricing` and a stub `/billing/checkout/[plan]` that shows "payments are handled by the billing service".
- Engineers cannot start message threads. Hidden profile fields are absent from the page, not blank.
- Copy and look: plain language. No gradient-filled text, no two-tone headlines, no "New" announcement pills, no glow or dot-grid backgrounds, no invented statistics in production pages (mock numbers come from fixtures). Mock data uses fictional employers only.
- Money is `{ amount, currency }` shown by `formatMoney` (KES default). Times are UTC ISO strings shown in Africa/Nairobi by `formatDate` and `timeAgo`. Documents are shown through `signedUrl`, never public URLs.
- Pages, layouts and actions get data only through `getServices()`; never import `src/mock` or `src/http` (ESLint `no-restricted-imports`). Links use `href(name, params)` from `src/lib/routes.ts`, never string-built paths.
- `dangerouslySetInnerHTML` only for `descriptionHtml` and JSON-LD (with `<` escaped as `<`).
- Work on branch `nextjs-build`; app code only under `web/` (plus root `.gitignore`); `frontend/` is read-only reference. Commit after every task.

## Review Focus

1. **Open redirect via `next`.** `//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:alert(1)`, `/%2F%2Fevil.com`, `/%0d%0aSet-Cookie:x`, a 2049-char path and empty must fall back to the role dashboard. (Task 5; used by Task 7.)
2. **Hostile query strings on job search.** `page=0`, `page=-3`, `page=abc`, `page=999999`, `salary_min=abc`, a 600-character `q`, `q=%00`, emoji and repeated params render a normal page or empty state, never a 500. (Task 4.)
3. **Session expiry during a client action.** A Server Action or polling fetch after the session ended navigates to `/login?next=<current page>`; it never renders the login page inside a fragment or fails silently. (Task 5, Task 11.)
4. **Unescaped user text and XSS.** Job titles, cover letters, messages, notes and profile fields containing `<script>` appear escaped; JSON-LD with `</script>` in a title does not break out. (Tasks 4, 8, 11, 14.)
5. **Reaching someone else's record.** Another engineer's application or thread, another company's job or applicant, a hidden profile: 404, not 403 and not the data. (Tasks 6, 9, 11, 13, 14.)
6. **Server Action CSRF and origin.** A cross-origin POST to an action or to `/api/uploads/sign` is refused; a missing or wrong `x-csrf-token` is 403. (Tasks 5, 8.)
7. **Middleware matcher gaps.** Every guarded page also guards itself: a test calls each guarded page and action without a session and expects redirect or refusal even with middleware bypassed. (Task 5, then each area task.)
8. **Caching of personalised responses.** Any response to a request with `ec_session` has `Cache-Control: private, no-store`; the service worker never stores a signed-in page. (Tasks 5, 17.)
9. **Secrets in client bundles.** `.next/static` never contains `SESSION_SECRET`, `API_BASE_URL`'s value or the demo password. (Tasks 1, 17.)

---

## File Structure

```
.gitignore                       root: web/node_modules, web/.next, web/test-results, web/playwright-report, web/.env*.local
web/
  package.json next.config.ts tsconfig.json tailwind.config.ts postcss.config.mjs eslint.config.mjs
  vitest.config.ts playwright.config.ts .env.example
  src/app/
    layout.tsx globals.css fonts/ not-found.tsx error.tsx global-error.tsx forbidden/ offline/
    (public)/ page.tsx jobs/ companies/ engineers/ pricing/ billing/ about contact terms privacy help
    (auth)/   login register verify forgot-password reset-password
    (app)/me/ (app)/employer/   (admin)/admin/   dev/   api/
    sitemap.ts robots.ts manifest.ts
  src/components/{ui,forms,cards,layout}/
  src/features/<domain>/{actions.ts,schemas.ts,*.tsx}
  src/contracts/{core,jobs,companies,profiles,applications,messaging,notifications,uploads,plans,admin,auth,services,endpoints}.ts
  src/services/index.ts
  src/mock/{store,scenarios,clock,rate-limit,index}.ts  src/mock/services/*.ts  src/mock/fixtures/*.ts
  src/http/{client,index}.ts  src/http/services/*.ts
  src/lib/{routes,format,fetch-json,csrf}.ts  src/lib/auth/{session,guards,safe-next,rules,current-user}.ts
  src/emails/*.tsx  src/middleware.ts
  test/{setup,next-mocks,session}.ts   src/**/*.test.ts(x)
  e2e/{manifest,smoke.spec,api.spec,links.spec,flows.spec,a11y.spec,helpers}.ts
  scripts/{check-budgets,check-secrets,gen-docs,emails-export}.mjs
  docs/
```

## Task conventions

- Unit and component tests: `npm test -- <path>` (Vitest). HTTP-level checks: `npm run e2e -- --project=api|smoke|links|flows|a11y` (Playwright starts `next dev` on port 3100 via `webServer`, `MOCK=1`).
- Every route a task adds is appended to `e2e/manifest.ts` as `{ path, role, status }` (role `anon | engineer | employer_owner | employer_recruiter | employer_viewer | admin`). The `smoke` project fails if a `page.tsx` or `route.ts` is in neither the manifest nor `EXEMPT`.
- Every service method a task adds gets: the interface method with doc comment, the mock implementation, the http implementation (`apiFetch` one-liner), and a row in `src/contracts/endpoints.ts`.
- "Verify in browser": `npm run dev`, open the named pages in the Browser pane at 390 px and 1280 px, confirm no layout break, no horizontal scroll, and the named states are reachable from `/dev`.

---

### Task 1: Scaffold with a running Demo A home shell

**Files:**
- Create: root `.gitignore`; `web/{package.json,next.config.ts,tsconfig.json,tailwind.config.ts,postcss.config.mjs,eslint.config.mjs,vitest.config.ts,.env.example}`, `web/src/app/{layout.tsx,globals.css,page.tsx}`, `web/src/app/fonts/{bricolage-grotesque-latin-wght-normal,dm-sans-latin-wght-normal}.woff2` (copied from `frontend/app/static/fonts/`), `web/scripts/{check-budgets,check-secrets}.mjs`, `web/budgets.json`, `web/test/setup.ts`, `web/src/app/page.test.tsx`, `web/scripts/scripts.test.ts`

**Interfaces:**
- Produces npm scripts: `dev` (`next dev -p 3000`), `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `e2e` (added Task 5), `check:budgets`, `check:secrets`.
- `tailwind.config.ts`: tokens ported verbatim from `frontend/tailwind.config.js`; `fontFamily.heading`/`body` use CSS vars `--font-heading`/`--font-body` set by `next/font/local` in `layout.tsx`.
- `budgets.json`: `{ "publicJsKb": 130, "appJsKb": 170, "cssKb": 40, "appPrefixes": ["/me", "/employer", "/admin", "/dev"] }`.
- `check-budgets.mjs`: reads `.next/app-build-manifest.json`, gzip-sums each route's unique `.js` chunks and all `.css`, exits 1 with a table on overrun. `check-secrets.mjs`: exits 1 if any file in `.next/static` contains `process.env.SESSION_SECRET`'s value, `API_BASE_URL`'s value or `engineers-demo`.
- `page.tsx` (home) is a static Demo A shell for now: header (logo, Browse jobs, For employers, Post a job, Log in), hero headline and search pill (GET form to `/jobs`), discipline row, footer. Replaced in Task 4.

- [ ] **Step 1: Write failing tests.** `page.test.tsx`: `renders hero search form posting to /jobs` (form `method="get"`, `action="/jobs"`, input `name="q"` with a label); `has no gradient text or announcement pill` (no element class contains `bg-clip-text` or text `New`). `scripts.test.ts`: `root gitignore ignores web build output` (root `.gitignore` lines include `web/node_modules`, `web/.next`); `budget script fails on oversize fixture manifest` (runs `check-budgets.mjs` against `scripts/__fixtures__/big` and expects exit 1, and exit 0 for `small`).
- [ ] **Step 2: Run `npm test`; expect failures.**
- [ ] **Step 3: Scaffold** (`npm init` by hand, not `create-next-app`, to avoid template cruft): install `next@15.5 react@19 react-dom@19 zod iron-session server-only`, dev `typescript @types/react @types/node tailwindcss@3.4 postcss autoprefixer vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom eslint eslint-config-next`. Implement layout, fonts, globals (focus ring in teal token, reduced-motion rule), home shell, both scripts, root `.gitignore`.
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:budgets`, `npm run check:secrets`; expect all pass.**
- [ ] **Step 5: Verify in browser: `npm run dev`, open `http://localhost:3000` at 390 and 1280 px; fonts load from `/_next/static/media`, no request leaves localhost.**
- [ ] **Step 6: Commit** `chore(web): scaffold Next.js app with Demo A home shell`.

---

### Task 2: Contracts core, routes table, formatters, services container, mock store

**Files:**
- Create: `web/src/contracts/{core,auth,services,endpoints}.ts`, `web/src/services/index.ts`, `web/src/mock/{index,store,scenarios,clock}.ts`, `web/src/mock/services/{auth,jobs,applications,profiles,employers,messaging,notifications,uploads,plans,admin}.ts` (empty classes), `web/src/http/{client,index}.ts`, `web/src/http/services/*.ts` (empty classes), `web/src/lib/{routes,format}.ts`, `web/test/next-mocks.ts`, tests `web/src/contracts/core.test.ts`, `web/src/lib/{routes,format}.test.ts`, `web/src/services/index.test.ts`, `web/src/contracts/endpoints.test.ts`

**Interfaces:**
- `core.ts`: `type Money = { amount: number; currency: string }`; `type Page<T> = { items: T[]; page: number; perPage: number; total: number }`; `pageCount(p: Page<unknown>): number` (at least 1; perPage <= 0 gives 1), `hasPrev`, `hasNext`; `type FormState = { status: "idle" | "error" | "ok"; values: Record<string, string>; errors: Record<string, string[]>; formErrors: string[]; message?: string }`; `idleForm(values?)`, `formError(state, field): string | undefined`, `fromZodError(err: ZodError, values): FormState`; `type ISODate = string`.
- `auth.ts`: `type Role = "engineer" | "employer" | "admin" | "partner"`; `type CompanyRole = "owner" | "recruiter" | "viewer"`; `type AdminPermission = "verify" | "moderate" | "users" | "content" | "audit"`; `type CurrentUser = { id; name; initials; avatarUrl: string | null; role: Role; emailVerified; phoneVerified; company: { id; name; verified; plan; capabilities: string[] } | null; companyRole: CompanyRole | null; plan: "free" | "premium"; permissions: AdminPermission[]; unreadNotifications: number; unreadMessages: number }`.
- `services.ts`: ten empty interfaces `AuthService ... AdminService` and `type Services = { auth; jobs; applications; profiles; employers; messaging; notifications; uploads; plans; admin }`.
- `endpoints.ts`: `type Endpoint = { service: keyof Services; method: string; http: "GET" | "POST" | "PUT" | "DELETE"; path: string; auth: "none" | "user" | Role; request?: string; response: string }`; `export const ENDPOINTS: Endpoint[]`.
- `services/index.ts` (`server-only`): `getServices(): Promise<Services>`; `SERVICES` env `mock` (default when `MOCK=1`) or `http`; `http` without `API_BASE_URL` throws `Error("API_BASE_URL is required when SERVICES=http")`.
- `mock/index.ts`: `createMockServices(ctx: MockContext): Services`, `type MockContext = { flags: ReadonlySet<ScenarioFlag>; now: () => Date }`. `mock/store.ts`: `getStore(): Store` (singleton on `globalThis.__ecStore`), `resetStore(): void`, `registerSeed(name: string, seed: (s: Store) => void)`. `mock/scenarios.ts`: `SCENARIO_FLAGS` (the eight values), `type ScenarioFlag`, `parseScenarioCookie(v: string | undefined): Set<ScenarioFlag>` (unknown values dropped).
- `http/client.ts`: `apiFetch<T>(path: string, init: { method?; body?; token?: string }): Promise<T>` with `cache: "no-store"`; throws `ApiError(status, body)`; `http/index.ts`: `createHttpServices(cfg: { baseUrl: string; token: string | null }): Services`.
- `routes.ts`: `ROUTES` record keyed by the base-spec endpoint names (`"home.index"`, `"jobs.list"`, `"jobs.detail"`, ... every route in base spec section 6 plus `site.offline`, `dev.index`, `dev.styleguide`, `billing.checkout`, `errors.forbidden`) mapping to path templates; `href(name: RouteName, params?: Record<string, string | number>, query?: Record<string, string>): string` (encodes params; throws on missing param); `roleDashboard(role: Role | null): string` (`engineer` `/me`, `employer` `/employer`, `admin` `/admin`, else `/`).
- `format.ts`: `formatMoney(m: Money, opts?: { compact?: boolean }): string` (`{280000,"KES"}` -> `"KES 280,000"`, compact `"KES 280k"`, 1,000,000 compact `"KES 1m"`, 999,999 compact `"KES 1m"`); `formatMoneyRange(min: Money | null, max: Money | null): string`; `formatDate(iso: ISODate, style?: "short" | "long"): string` in Africa/Nairobi (`"2026-12-12T21:30:00Z"` -> `"13 Dec 2026"`); `timeAgo(iso, now: Date): string` (`"just now"` under 60 s and for future times, `"4h ago"`, `"2 days ago"`, `"3 weeks ago"`); `initials(name): string` (`"Wanjiru Kamau"` -> `"WK"`, empty -> `"?"`).

- [ ] **Step 1: Write failing tests:** `page count math` (total 45 perPage 20 -> 3; total 0 -> 1; page 2 of 3 hasPrev and hasNext); `fromZodError maps field and form errors`; `href builds every route and encodes params` (`href("jobs.detail",{slug:"a b"})` -> `/jobs/a%20b`; every `ROUTES` key builds with dummy params); `roleDashboard per role`; format tests with the exact values above; `getServices returns all ten services in mock mode`; `http mode without API_BASE_URL throws`; `resetStore restores seeded data`; `parseScenarioCookie drops unknown flags`; `every mock service method has an endpoint row` (reflects over mock class prototypes vs `ENDPOINTS`; empty for now, guards later tasks).
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run `npm test` and `npm run typecheck`; expect pass.**
- [ ] **Step 5: Commit** `feat(web): contracts core, routes, formatters and services container`.

---

### Task 3: Design system components, layouts, styleguide

**Files:**
- Create: `web/src/components/ui/{Button,Badge,VerifiedBadge,StatusPill,Avatar,EmptyState,Tabs,Modal,Menu,Toast,Icon,Skeleton,Pagination}.tsx`, `web/public/sprite.svg`, `web/src/components/forms/{Field,Select,Checkbox,Radio,Chip,Stepper,SubmitButton,FormErrors}.tsx`, `web/src/components/cards/{JobCard,CompanyCard,EngineerCard,PriceCard,CompanyTile}.tsx`, `web/src/components/layout/{PublicShell,AuthShell,AppShell,AdminShell,Header,Footer,BottomTabs,Sidebar,AccountMenu}.tsx`, `web/src/app/dev/styleguide/page.tsx`, `web/src/app/(public)/layout.tsx`, `web/src/app/(auth)/layout.tsx`, tests `web/src/components/**/*.test.tsx`
- Modify: `web/src/app/page.tsx` (move to `(public)/page.tsx`, use `PublicShell`)

**Interfaces:**
- `Button({ variant?: "primary" | "secondary" | "ghost" | "danger"; href?: string; ...button props })` renders `<a>` when `href`, min height 44 px. `SubmitButton` uses `useFormStatus` (`aria-busy`, disabled while pending).
- `Field({ name, label, hint?, error?: string, ...input props })` wires `aria-describedby` and `aria-invalid`. `Select`, `Checkbox`, `Radio` same pattern. `FormErrors({ state: FormState })` renders `formErrors` in `role="alert"`.
- This task creates `src/contracts/jobs.ts` with `CompanyRef` and `JobSummary` exactly as listed in Task 4 (Task 4 adds the rest), so cards can be typed now.
- `JobCard({ job: JobSummary; saveSlot?: ReactNode })`; `CompanyTile({ name })` blueprint-grid tile with initial. `Pagination({ page: Page<unknown>; hrefFor: (n: number) => string })`.
- `AppShell({ user: CurrentUser; nav: NavItem[]; children })`, `type NavItem = { label; href; icon; count?: number }`; `engineerNav(user)`, `employerNav(user)` (hides team for non-owners), `adminNav(user)` (only sections whose permission the user has; empty when user null).
- `Modal` and `Menu` (client): focus trap, Escape closes and returns focus to the trigger.
- `/dev/styleguide` renders every component in every state; returns 404 unless `MOCK=1` (`notFound()`).

- [ ] **Step 1: Write failing tests:** `Field links error to input via aria-describedby`; `Button with href renders link with min-h-11`; `Menu Escape returns focus to trigger`; `Modal traps focus`; `adminNav lists only permitted sections and none for null`; `employerNav hides team for viewer`; `JobCard escapes script in title`; `JobCard uses formatMoneyRange compact`; `Footer links are at least 44px tall` (class check `min-h-11`); `AppShell has a non-empty h1 slot` (title prop required); `styleguide 404 without MOCK`.
- [ ] **Step 2: Run; expect failures.**
- [ ] **Step 3: Implement, porting the look from `design/demo-a-warm.html` and behaviour from `frontend/app/templates/components/`.** Public header shows primary nav from `md` (720 px) up and the bottom tab bar below it, so 720 to 1024 px has navigation. No gradient text, no announcement pill.
- [ ] **Step 4: Run tests, typecheck, lint; expect pass.**
- [ ] **Step 5: Verify in browser: `/dev/styleguide` at 390 and 1280 px, every component and state, focus rings when tabbing.**
- [ ] **Step 6: Commit** `feat(web): design system components and layouts`.

---

### Task 4: Jobs and home: P01, P02, P03, P05, P06 (public site clickable)

**Files:**
- Create: `web/src/mock/fixtures/{companies,jobs}.ts` (ported from `frontend/app/services/mock/fixtures/`, same ids and slugs), `web/src/mock/services/jobs.ts` (fill), `web/src/http/services/jobs.ts` (fill), `web/src/features/jobs/{filters.ts,JobFiltersBar.tsx,FilterSheet.tsx,ResultsAnnouncer.tsx,JobPostingJsonLd.tsx,SaveButton.tsx}`, `web/src/app/(public)/page.tsx`, `web/src/app/(public)/jobs/{page.tsx,[slug]/page.tsx,[slug]/gone/page.tsx,discipline/[d]/page.tsx,location/[l]/page.tsx}`, `web/src/middleware.ts` (410 rewrite only for now), tests `web/src/features/jobs/*.test.ts(x)`, `web/src/mock/services/jobs.test.ts`, `web/src/middleware.test.ts`
- Modify: `web/src/contracts/{jobs,services,endpoints}.ts`

**Interfaces:**
- Types (`CompanyRef` and `JobSummary` already exist from Task 3): `CompanyRef = { name; slug; logo: string | null; verified: boolean }`; `JobStatus = "draft" | "pending_review" | "live" | "expired" | "closed" | "rejected"`; `JobSummary = { id; slug; title; company: CompanyRef; location; remote: boolean; type; discipline; salaryMin: Money | null; salaryMax: Money | null; postedAt: ISODate; expiresAt: ISODate | null; saved: boolean }`; `JobDetail = JobSummary & { descriptionHtml; responsibilities: string[]; requirements: string[]; skills: string[]; registrationRequired: string | null; applicantCount: number; status: JobStatus; similar: JobSummary[] }`; `JobFilters` (`q, discipline, location, type, remote, salaryMin, salaryMax, postedWithin, sort, page`) with option tables `DISCIPLINES, LOCATIONS, JOB_TYPES, POSTED_WITHIN, SORTS` copied from `frontend/contracts/models.py`.
- `filters.ts`: `parseJobFilters(sp: Record<string, string | string[] | undefined>): JobFilters` (port of `JobFilters.from_args`: never throws, first value of repeated params wins, `q` cleaned and cut to 100, `page` 1..100000), `filtersToQuery(f: JobFilters, overrides?): Record<string, string>`, `isFiltered(f): boolean`.
- `JobService`: `search(filters: JobFilters, viewerId: string | null): Promise<Page<JobSummary>>`; `get(slug: string, viewerId: string | null): Promise<JobDetail | null>` (null unless `live`, `expired` or `closed`); `status(slug: string): Promise<JobStatus | "removed" | null>`; `latest(n: number): Promise<JobSummary[]>`; `cityCounts(): Promise<{ city: string; slug: string; count: number }[]>`; `hiringCompanies(n: number): Promise<CompanyRef[]>`; `toggleSaved(userId: string, jobId: string): Promise<{ saved: boolean } | null>` — doc comment: **"Refused (returns null) unless the job exists and its status is `live`, the same visibility rule the job detail page uses."**
- Endpoints rows: `GET /jobs`, `GET /jobs/{slug}`, `GET /jobs/{slug}/status`, `GET /jobs/latest`, `GET /jobs/city-counts`, `GET /companies/hiring`, `POST /me/saved-jobs/{jobId}/toggle`.
- Middleware (`runtime: "nodejs"`): for `/jobs/<slug>` (single segment) whose `status` is `expired | closed | removed`, `NextResponse.rewrite(<origin>/jobs/<slug>/gone, { status: 410 })`. Scenario `expired_job` makes the first fixture job report `expired`.
- `SaveButton({ job: JobSummary; signedIn: boolean })`: anonymous renders a link to `/login?next=<job path>`; signed-in wiring happens in Task 5.
- Fixtures: at least 24 jobs across 8 fictional employers, 4 disciplines, 5 cities plus remote, one expired, one draft, one pending_review, one employer `verified: false`.

- [ ] **Step 1: Write failing tests:** `parseJobFilters never throws on hostile input` (every Review Focus 2 value, `?page=abc&page=2`, arrays); `parseJobFilters keeps valid values`; `search filters by discipline` (civil only Civil titles); `get returns null for draft job`; `toggleSaved refuses draft, pending_review, expired and unknown jobs` (null each) and `toggleSaved toggles a live job`; `JobPostingJsonLd escapes less-than` (title `</script><script>alert(1)</script>` gives no `</script` inside the JSON); `detail page renders canonical and report link`; `unverified employer shows pending, not badge`; `home numbers come from fixtures` (mock `cityCounts` returns 7 -> page shows 7); `middleware rewrites expired job with 410` and `leaves live job alone`; `ResultsAnnouncer announces count in aria-live polite`; `JobFiltersBar moves focus to results heading after navigation`. Add Playwright `api` cases later in Task 5 manifest: `/jobs?page=-3` 200, `/jobs/<expired>` 410.
- [ ] **Step 2: Run; expect failures. Step 3: implement.** `/jobs` is a GET form that works without JS; the client bar pushes the URL in `startTransition`. `generateMetadata` on every page; filtered `/jobs` is `noindex, follow`.
- [ ] **Step 4: Run tests and typecheck; expect pass.**
- [ ] **Step 5: Verify in browser: home, `/jobs` with filters and mobile filter sheet, a detail page, the gone page via scenario cookie set by hand (`dev_scenario=expired_job`), DevTools shows 410.**
- [ ] **Step 6: Commit** `feat(web): public home, job listing and job detail`.

---

### Task 5: Sessions, guards, middleware rules, demo accounts, dev toolbar, smoke harness

**Files:**
- Create: `web/src/lib/auth/{session,safe-next,guards,rules,current-user}.ts`, `web/src/lib/{csrf,fetch-json}.ts`, `web/src/mock/{rate-limit}.ts`, `web/src/mock/fixtures/users.ts` (ported), `web/src/mock/services/auth.ts` (fill), `web/src/features/jobs/actions.ts` (`toggleSavedAction`), `web/src/app/dev/{page.tsx,actions.ts}`, `web/src/app/forbidden/page.tsx`, `web/test/session.ts`, `web/playwright.config.ts`, `web/e2e/{manifest,helpers,smoke.spec,api.spec}.ts`, tests `web/src/lib/auth/*.test.ts`, `web/src/mock/rate-limit.test.ts`, `web/src/middleware.test.ts` (extend)
- Modify: `web/src/middleware.ts`, `web/src/features/jobs/SaveButton.tsx`, `web/src/components/layout/Header.tsx` (account menu, logout form), `web/package.json` (`e2e`, `@playwright/test`)

**Interfaces:**
- `session.ts`: `type SessionData = { sid?: string; userId?: string; pendingUserId?: string; csrf?: string; issuedAt?: number }`; `getSession(): Promise<IronSession<SessionData>>`; `sessionOptions` (cookie `ec_session`, flags per Global Constraints, maxAge 604800); `startSession(userId: string): Promise<void>` (rotates `sid` and `csrf`); `endSession(): Promise<void>`. `SESSION_SECRET` rule per delta 5.
- `safe-next.ts`: `safeNext(target: unknown, fallback: string): string` (rules in delta 5, port of `frontend/app/guards.py`); `loginUrl(next: string): string`.
- `current-user.ts`: `getCurrentUser(): Promise<CurrentUser | null>` (session -> `services.auth.getUser(userId)`; applies `email_unverified`, `phone_unverified` scenario flags in mock).
- `guards.ts`: `requireUser(next?: string): Promise<CurrentUser>`; `requireRole(...roles: Role[])`; `requireCompanyRole(...roles: CompanyRole[])`; `requirePermission(p: AdminPermission)`; `requireAnyPermission()`; `requireVerifiedEmail()`. Anonymous -> `redirect(loginUrl(next))`. Wrong role -> `redirect(href("errors.forbidden"))` (pages cannot set a status; the normal path already got the 403 rewrite from middleware, so this is the defence-in-depth branch). In Server Actions the same guards are called first.
- `rules.ts`: `ROUTE_RULES: { prefix: string; check: Rule }[]` exactly per delta 5; `matchRule(pathname): Rule | null`; `evaluate(rule, user: CurrentUser | null, env: { mock: boolean }): "allow" | "login" | "forbidden" | "notfound"`.
- `middleware.ts`: matcher per delta 5; order: `/dev` gate, rule evaluation (login redirect with `safeNext`'d `next`; 403 rewrite to `/forbidden`), 410 job rewrite (Task 4), `Cache-Control: private, no-store` when `ec_session` present, `x-ec-public: 1` when absent.
- `csrf.ts`: `assertSameOrigin(req: Request): void`, `assertCsrf(req: Request, session: SessionData): void` (both throw `HttpError(403)`). `fetch-json.ts` (client): `fetchJson<T>(url, init?): Promise<T>`; on 401 reads `{ login }` and `window.location.assign(safeNext(login, "/login"))`.
- `AuthService`: `authenticate(identifier: string, password: string): Promise<AuthResult>` (`{ status: "ok" | "needs_2fa" | "invalid" | "rate_limited"; userId?: string; retryAfter?: number }`); `getUser(userId: string): Promise<CurrentUser | null>`; endpoints `POST /auth/login`, `GET /auth/users/{id}`.
- `rate-limit.ts`: `class RateLimiter { constructor(opts: { max: 5; windowMs: 900000; now: () => number }); hit(key: string): { limited: boolean; retryAfter: number }; reset(key: string): void }` with expiry.
- Demo accounts (`DEMO_ACCOUNTS`): `engineer`, `employer_owner`, `employer_recruiter`, `employer_viewer`, `admin` (all permissions, 2FA on); `DEMO_PASSWORD = "engineers-demo"` only exported when `MOCK=1`.
- `/dev` (MOCK only): account switch, scenario checkboxes, reset store; actions `switchAccountAction`, `setScenariosAction`, `resetStoreAction`.
- `toggleSavedAction(jobId: string): Promise<{ saved: boolean } | { error: "not_found" }>`; `requireUser` first; `SaveButton` uses it with optimistic state.
- `e2e/helpers.ts`: `loginAs(page | request, account)` via `/dev` switch. `e2e/manifest.ts`: `type Case = { path: string; as: Account | "anon"; status: number }`, `MANIFEST: Case[]`, `EXEMPT: string[]`.

- [ ] **Step 1: Write failing tests:** `safeNext rejects hostile inputs` (all of Review Focus 1, plus `/\\evil`, `/a b`, `/%252F%252Fevil.com`) and `keeps /jobs?q=a`; `session cookie flags` (seal via `test/session.ts`, assert HttpOnly, SameSite Lax, Secure when `NODE_ENV=production`); `startSession rotates sid and csrf`; `missing SESSION_SECRET throws outside MOCK`; `middleware redirects anonymous /me to /login?next=%2Fme`; `middleware rewrites engineer on /employer to /forbidden with 403`; `middleware admin without verify gets 403 on /admin/verification`; `middleware /dev is 404 without MOCK`; `middleware sets private no-store with session cookie`; `requireRole redirects even when middleware is bypassed` (call guard directly with no session); `assertCsrf rejects missing and wrong token`, `assertSameOrigin rejects foreign Origin`; `rate limiter limits after 5 and expires after window` (fake clock); `toggleSavedAction requires login` and `returns not_found for draft job`; `fetchJson follows 401 login only through safeNext` (`{login:"//evil.com"}` goes to `/login`). Playwright `smoke`: every manifest case returns its status, and `every page and route file is in manifest or EXEMPT`. Playwright `api`: `server action from foreign Origin is rejected`; `/jobs?page=-3` 200; expired job 410.
- [ ] **Step 2: Run; expect failures. Step 3: implement.** If `NextResponse.rewrite(url, { status })` does not carry the status in 15.5, switch 403 to `experimental.authInterrupts` + `forbidden()` and 410 to a route handler at `/jobs/[slug]/gone` returning the rendered page; record the choice in the commit message.
- [ ] **Step 4: Run `npm test` and `npm run e2e -- --project=api --project=smoke`; expect pass.**
- [ ] **Step 5: Verify in browser: `/dev` switches between the five accounts and the header reflects each; save a job, reload, still saved; scenario toggles show.**
- [ ] **Step 6: Commit** `feat(web): sessions, guards, middleware, dev toolbar and smoke harness`.

---

### Task 6: Companies, public profiles, pricing, static pages, errors (P07 to P12)

**Files:**
- Create: `web/src/contracts/{companies,profiles,plans}.ts`, `web/src/mock/fixtures/{profiles,plans}.ts`, `web/src/mock/services/{employers,profiles,plans}.ts` (fill public parts), http counterparts, `web/src/features/site/{actions.ts,schemas.ts,ContactForm.tsx}`, pages `web/src/app/(public)/{companies/page.tsx,companies/[slug]/page.tsx,engineers/[handle]/page.tsx,pricing/page.tsx,billing/checkout/[plan]/page.tsx,about,contact,terms,privacy,help}/page.tsx`, `web/src/app/{not-found,error,global-error}.tsx`, `web/src/app/(public)/{too-many-requests,maintenance}/page.tsx`, `web/src/app/sitemap.ts`, `web/src/app/robots.ts`, tests alongside
- Modify: `web/src/contracts/{services,endpoints}.ts`, `web/src/app/forbidden/page.tsx` (restyle), `web/e2e/manifest.ts`

**Interfaces:**
- Types: `Company = { id; slug; name; industry; size; website: string | null; logo: string | null; about; verified; openJobs: number }`; `Visibility = "public" | "employers" | "hidden"`; `EngineerProfile` (fields of base spec 5.4 in camelCase, contact fields optional so hidden ones are absent) with `completeness: Completeness`; `Completeness = { percent: number; missing: { step: ProfileStep; label: string }[] }`; `ProfileStep = "basics" | "experience" | "education" | "skills" | "certifications" | "portfolio" | "preferences"`; `Plan = { code: "free" | "premium" | "pay_per_post" | "growth" | "scale"; name; audience: "engineer" | "employer"; price: Money; period: "month" | "job" | null; features: string[]; capabilities: string[] }` (table as base spec 5.7). Capability names: `can_feature_jobs` and `can_message_candidates` (growth, scale), `can_search_candidates` (scale), `sms_alerts` and `profile_boost` (premium). Pages check capabilities, never plan codes.
- `EmployerService.directory(q: string, page: number): Promise<Page<Company>>`, `.getPublic(slug): Promise<Company | null>`, `.publicJobs(slug): Promise<JobSummary[]>`; `ProfileService.getPublic(handle: string, viewer: CurrentUser | null): Promise<EngineerProfile | null>` (already filtered; null when the viewer may not see it); `PlanService.plans(): Promise<Plan[]>`.
- `contactAction(prev: FormState, fd: FormData): Promise<FormState>` (zod: name 2..80, email, message 10..2000).
- Error pages link home and use `PublicShell`; `error.tsx` is a client component with a "Try again" button.

- [ ] **Step 1: Write failing tests:** `hidden profile is null for everyone but owner`; `employers visibility null for anonymous, present for verified employer`; `hidden contact fields absent from rendered HTML` (email string not present when `showEmail` false); `pricing buttons link to /billing/checkout/<code>`; `checkout stub shows billing service notice`; `contact action returns field errors then ok message`; `sitemap lists live jobs and excludes draft and expired`; `robots disallows /me /employer /admin /dev /api`; `server_error scenario renders error boundary` (Playwright smoke case status 500); manifest cases for every new page.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run unit and `smoke`; expect pass.**
- [ ] **Step 5: Verify in browser: directory, company page, a profile in each visibility state, pricing, contact, 403, 404, 410, 429, 500, maintenance.**
- [ ] **Step 6: Commit** `feat(web): companies, public profiles, pricing, static and error pages`.

---

### Task 7: Authentication screens (A01 to A11)

**Files:**
- Create: `web/src/features/auth/{actions.ts,schemas.ts,LoginForm.tsx,TwoFactorForm.tsx,RegisterForms.tsx,OtpForm.tsx,ResendCountdown.tsx,PasswordInput.tsx}`, pages under `web/src/app/(auth)/{login,login/2fa,register,register/engineer,register/employer,register/complete,verify/email,verify/email/[token],verify/phone,forgot-password,reset-password/[token]}/page.tsx`, `web/src/app/(auth)/oauth/[provider]/route.ts` (mock only), tests alongside
- Modify: `web/src/mock/services/auth.ts`, `web/src/http/services/auth.ts`, `web/src/contracts/{auth,services,endpoints}.ts`, `web/e2e/manifest.ts`

**Interfaces:**
- `AuthService` adds: `registerEngineer(values: RegisterEngineerInput): Promise<{ userId: string } | FormState>`, `registerEmployer(values: RegisterEmployerInput): Promise<{ userId: string } | FormState>`, `verifyTotp(userId, code): Promise<boolean>`, `verifyEmail(token): Promise<"ok" | "expired" | "invalid">`, `resendEmail(userId): Promise<void>`, `sendPhoneOtp(userId): Promise<void>`, `verifyPhone(userId, code): Promise<boolean>`, `requestPasswordReset(identifier): Promise<void>`, `resetPassword(token, password): Promise<boolean>`, `completeSocialSignup(userId, role: "engineer" | "employer"): Promise<void>`, `logout(sid): Promise<void>`.
- Actions: `loginAction`, `twoFactorAction`, `registerEngineerAction`, `registerEmployerAction`, `completeAction`, `verifyPhoneAction`, `resendAction`, `forgotAction`, `resetAction`, `logoutAction` — each `(prev: FormState, fd: FormData) => Promise<FormState>` except `logoutAction(): Promise<never>` (redirects to `/?signed_out=1`).
- Post-login target: `safeNext(fd.get("next"), roleDashboard(user.role))`. Password minimum 8. Wrong password message exactly `Incorrect email or password`. Rate-limited message includes `retryAfter` in minutes. Admin login screen states 2FA is required. `ResendCountdown` has `data-cooldown="60"`.

- [ ] **Step 1: Write failing tests:** `login redirects to safe next or dashboard`; `wrong password shows generic message only` (no field errors); `twofa scenario keeps user unauthenticated until code` (`pendingUserId` set, `userId` unset); `login rotates session id`; `rate_limited scenario shows wait time`; `register duplicate email error`; `register short password error`; `verify email ok, expired, invalid states`; `otp form has 60s cooldown`; `logout is a POST form and clears session`; `signed-in user visiting /login is redirected to dashboard`; `oauth new user lands on /register/complete`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: register as engineer and as employer, login, 2FA, forgot and reset at 390 px, with JS disabled once for login.**
- [ ] **Step 6: Commit** `feat(web): authentication screens and flows`.

---

### Task 8: Uploads, profile builder, apply flow (P04, E02, E03)

**Files:**
- Create: `web/src/contracts/{uploads,applications}.ts`, `web/src/mock/services/{uploads,profiles,applications}.ts` (fill), http counterparts, `web/src/app/api/uploads/sign/route.ts`, `web/src/app/api/mock-upload/[key]/route.ts`, `web/src/features/uploads/UploadField.tsx`, `web/src/features/profile/{actions.ts,schemas.ts,StepForm.tsx,CompletenessMeter.tsx}`, `web/src/features/apply/{actions.ts,schemas.ts,ApplyForm.tsx}`, pages `web/src/app/(app)/me/profile/{page.tsx,[step]/page.tsx}`, `web/src/app/(app)/me/layout.tsx`, `web/src/app/(public)/jobs/[slug]/apply/{page.tsx,done/page.tsx}`, tests alongside
- Modify: contracts `services.ts`, `endpoints.ts`, `web/e2e/manifest.ts`

**Interfaces:**
- `UploadKind = "cv" | "certificate" | "logo" | "avatar" | "portfolio" | "attachment" | "company_doc"`; `UploadService.sign(userId, req: { kind; filename; size; contentType }): Promise<{ url: string; fields: Record<string, string>; key: string } | { error: string }>` (pdf, png, jpg, webp; 10 MB); `.signedUrl(key, viewerId): Promise<string | null>`.
- `/api/uploads/sign` POST: `assertSameOrigin`, `assertCsrf`, 401 JSON `{ login }` when signed out, 422 `{ error }`.
- `ProfileService.getOwn(userId): Promise<EngineerProfile>`, `.saveStep(userId, step: ProfileStep, values: Record<string, unknown>): Promise<EngineerProfile | FormState>`, `.completeness(profile): Completeness`.
- `Application = { id; job: JobSummary; engineer: EngineerProfile; status: ApplicationStatus; coverLetter; cv: { name; signedUrl } | null; answers: Record<string, string>; notes: Note[]; timeline: { status; at: ISODate }[]; appliedAt: ISODate }`; `ApplicationStatus = "submitted" | "viewed" | "shortlisted" | "interview" | "rejected" | "hired" | "withdrawn"`; `Note = { id; author; body; at }`.
- `ApplicationService.apply(userId, slug, input: { cvKey: string | null; coverLetter: string; answers: Record<string, string> }): Promise<Application | FormState>`, `.myApplications(userId, status: ApplicationStatus | null, page: number): Promise<Page<Application>>`.
- `saveStepAction(step, prev, fd)`, `applyAction(slug, prev, fd)`; apply gate: signed in, email verified, completeness at least 60 (`profile_low` scenario forces 40).
- `UploadField({ kind; name; accept })` (client): checks type and size, `fetchJson` sign, PUT with progress, writes key to hidden input, disables submit while uploading, inline error with `role="alert"`.

- [ ] **Step 1: Write failing tests:** `sign rejects exe and oversize` (route 422, no key); `sign rejects foreign origin and missing csrf` (403); `sign returns 401 login json when signed out`; `apply anonymous redirects to login with next` (middleware); `apply blocked when email unverified` (message, no form); `apply blocked when profile low lists missing steps with links`; `successful apply appears in my applications`; `cover letter with script is escaped`; `saveStep returns saved state and new percent`; `unknown step is 404`; `registration number required when body chosen`; `UploadField disables submit while uploading`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: profile builder on a phone (autosave tick, upload progress and error), apply from a job through to confirmation.**
- [ ] **Step 6: Commit** `feat(web): uploads, profile builder and apply flow`.

---

### Task 9: Engineer dashboard, applications, saved jobs, alerts (E01, E04 to E07)

**Files:**
- Create: `web/src/contracts/alerts.ts`, `web/src/features/engineer/{actions.ts,AlertRow.tsx}`, pages `web/src/app/(app)/me/{page.tsx,applications/page.tsx,applications/[id]/page.tsx,saved/page.tsx,alerts/page.tsx}`, tests alongside
- Modify: mock and http `jobs.ts`, `applications.ts`; contracts `services.ts`, `endpoints.ts`; `web/e2e/manifest.ts`

**Interfaces:**
- `Alert = { id; filters: JobFilters; frequency: "daily" | "weekly"; active: boolean; createdAt }`.
- `JobService.saved(userId, page): Promise<Page<JobSummary & { status: JobStatus }>>`, `.alerts(userId): Promise<Alert[]>`, `.createAlert(userId, filters, frequency): Promise<Alert>`, `.toggleAlert(userId, alertId): Promise<Alert | null>`, `.deleteAlert(userId, alertId): Promise<boolean>`; `ApplicationService.get(userId, id): Promise<Application | null>` (null when not owned), `.withdraw(userId, id): Promise<Application | null>`; `.dashboard(userId): Promise<EngineerDashboard>` with `EngineerDashboard = { completeness: Completeness; matches: (JobSummary & { why: string })[]; statusCounts: Record<ApplicationStatus, number>; interviews: Interview[]; unreadThreads: ThreadSummary[] }` (`Interview` and `ThreadSummary` declared here in `src/contracts/messaging.ts`, filled in Task 11).
- Actions: `withdrawAction(id)`, `createAlertAction(prev, fd)` (prefilled from `?from=<query>` parsed by `parseJobFilters`), `toggleAlertAction(id)`, `deleteAlertAction(id)`.

- [ ] **Step 1: Write failing tests:** `other users application is 404`; `withdraw sets withdrawn and hides withdraw button`; `saved list shows expired marker`; `alert create prefilled from search filters`; `toggle and delete of another users alert return null`; `dashboard shows completeness, matches, interviews, messages`; `empty_lists scenario shows empty states with actions`; `engineer pages forbidden for employer` (smoke 403 cases).
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: dashboard, applications filter and timeline, saved, alerts at both widths; app shell sidebar and bottom bar.**
- [ ] **Step 6: Commit** `feat(web): engineer dashboard, applications, saved and alerts`.

---

### Task 10: Notifications and engineer settings (E11, E12)

**Files:**
- Create: `web/src/contracts/{notifications,settings}.ts`, `web/src/mock/services/notifications.ts` (fill), http counterpart, `web/src/app/api/notifications/badge/route.ts`, `web/src/features/notifications/{actions.ts,Badge.tsx}`, `web/src/features/settings/{actions.ts,schemas.ts,*Tab.tsx}`, pages `web/src/app/(app)/me/{notifications/page.tsx,settings/[tab]/page.tsx}`, tests alongside
- Modify: mock and http `profiles.ts`; contracts; `web/src/components/layout/AppShell.tsx` (bell); `web/e2e/manifest.ts`

**Interfaces:**
- `Notification = { id; kind; text; url; read: boolean; createdAt }`; `NotificationService.list(userId, page): Promise<Page<Notification>>`, `.markAllRead(userId): Promise<void>`, `.unreadCount(userId): Promise<number>`.
- `/api/notifications/badge` GET: `{ count: number }`, 401 `{ login }` signed out, `Cache-Control: private, no-store`.
- `Badge` (client): polls every 120000 ms while visible, via `fetchJson`.
- `SettingsTab = "account" | "privacy" | "notifications" | "security" | "data"`; `Settings = { account: {...}; privacy: { visibility: Visibility; showEmail; showPhone; showSalary; showCurrentEmployer }; notifications: {...}; security: { twoFactorEnabled; totpSecret?: string; linkedAccounts: string[] } }`; `ProfileService.getSettings(userId)`, `.saveSettings(userId, tab, values): Promise<Settings | FormState>`, `.requestExport(userId): Promise<void>`, `.requestDelete(userId, password): Promise<FormState | { graceUntil: ISODate }>`.

- [ ] **Step 1: Write failing tests:** `unknown settings tab is 404`; `privacy hidden makes public profile 404`; `per-field switches default off`; `export shows we will email you a link`; `delete requires correct password then shows grace banner with 14 days`; `markAllRead zeroes badge count`; `Badge polls at 120s only while visible` (fake timers, `visibilitychange`); `badge route 401 json when signed out`; `security tab shows 2FA key and code field`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: bell and badge, notification centre, every settings tab at 390 px.**
- [ ] **Step 6: Commit** `feat(web): notifications and settings`.

---

### Task 11: Messaging and interviews (E08 to E10, M11)

**Files:**
- Create: `web/src/mock/{services/messaging.ts,fixtures/threads.ts}` (fill), http counterpart, `web/src/app/api/threads/[id]/messages/route.ts`, `web/src/features/messaging/{actions.ts,schemas.ts,Inbox.tsx,ThreadView.tsx,Composer.tsx,ThreadPoller.tsx,InterviewList.tsx}`, pages `web/src/app/(app)/me/{messages/page.tsx,messages/[id]/page.tsx,interviews/page.tsx}` and `web/src/app/(app)/employer/{messages/page.tsx,messages/[id]/page.tsx,messages/new/page.tsx,interviews/page.tsx}` (thin, same feature components), tests alongside
- Modify: `web/src/contracts/{messaging,services,endpoints}.ts`, `web/e2e/manifest.ts`

**Interfaces:**
- `Thread = { id; participants: { id; name; role }[]; jobRef: { slug; title } | null; lastMessage: Message | null; unread: number; messages: Message[] }`; `Message = { id; senderId; senderName; body; sentAt; attachment: { name; signedUrl } | null }`; `Interview = { id; applicationId; jobTitle; withName; scheduledAt; mode: "video" | "phone" | "onsite"; linkOrPlace; status: "proposed" | "accepted" | "declined" | "rescheduled" }`; `ThreadSummary = Omit<Thread, "messages">` (Task 9 declared `Interview` and `ThreadSummary` with these exact shapes).
- `MessagingService.threads(user: CurrentUser, q: string | null)`, `.getThread(user, id): Promise<Thread | null>` (null when not a participant), `.send(user, threadId, body, attachmentKey?: string): Promise<Message | FormState>`, `.newSince(user, threadId, afterId): Promise<Message[] | null>`, `.start(user, target: { applicationId?: string; handle?: string }, body): Promise<Thread | FormState | null>` (null when not allowed), `.interviews(user)`, `.respondInterview(user, id, action: "accept" | "decline" | "propose", proposedAt?: ISODate): Promise<Interview | null>`.
- `ThreadPoller` (client): `GET /api/threads/<id>/messages?after=<id>` every 15000 ms while visible; 401 -> login via `fetchJson`; route returns 404 for non-participants.
- `startThreadAction` requires employer role, and for a `handle` target the `can_message_candidates` capability; engineers get 403.

- [ ] **Step 1: Write failing tests:** `thread of another user is 404` (page and poll route); `engineer cannot start thread` (action refused, `/employer/messages/new` 403 for engineer); `employer can start thread with own applicant`; `employer cannot message stranger without capability`; `message body with script is escaped`; `send then poll returns only newer`; `empty body rejected with field error`; `interview accept updates status`; `inbox layout matches role`; `poll route returns 401 login json after session ends` (Review Focus 3).
- [ ] **Step 2: Run; expect failures. Step 3: implement (phone: list and conversation separate screens). Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: inbox and thread at both widths for both roles, interview accept, new message arriving via poll in a second tab.**
- [ ] **Step 6: Commit** `feat(web): messaging and interviews`.

---

### Task 12: Employer dashboard, setup, company, team, settings (M01 to M04, M16)

**Files:**
- Create: `web/src/features/employer/{actions.ts,schemas.ts,VerificationChecklist.tsx,TeamTable.tsx}`, pages `web/src/app/(app)/employer/{layout.tsx,page.tsx,setup/page.tsx,company/page.tsx,team/page.tsx,settings/[tab]/page.tsx}`, tests alongside
- Modify: mock and http `employers.ts`, contracts `companies.ts`, `services.ts`, `endpoints.ts`; `web/e2e/manifest.ts`

**Interfaces:**
- `EmployerService.dashboard(companyId): Promise<EmployerDashboard>` (`{ activeJobs: JobSummary[]; waitingApplicants: number; verification: VerificationStatus }`), `.getCompany(companyId): Promise<Company>`, `.verification(companyId): Promise<VerificationStatus>` (`{ status: "unverified" | "pending" | "verified" | "rejected"; reason: string | null; checklist: { item: string; done: boolean }[] }`), `.saveCompany(companyId, values): Promise<Company | FormState>`, `.team(companyId): Promise<TeamMember[]>` (`{ id; name; email; role: CompanyRole; pending: boolean }`), `.invite(companyId, email, role): Promise<TeamMember | FormState>`, `.removeMember(companyId, memberId): Promise<boolean>`.
- Actions guard with `requireCompanyRole("owner")` for team and company edit, `("owner","recruiter")` elsewhere; the UI hides controls by `companyRole`.

- [ ] **Step 1: Write failing tests:** `engineer forbidden on employer pages` (smoke); `viewer cannot invite and sees no invite button`; `verification states render, rejected shows reason`; `company edit validation errors`; `invite adds pending member, remove deletes`; `logo field uses upload kind logo`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: dashboard, setup checklist in each state, team, as owner and as viewer.**
- [ ] **Step 6: Commit** `feat(web): employer dashboard, setup, company and team`.

---

### Task 13: Employer jobs and the posting stepper (M05, M06)

**Files:**
- Create: `web/src/features/post-job/{actions.ts,schemas.ts,JobStepper.tsx,AutosaveIndicator.tsx}`, pages `web/src/app/(app)/employer/jobs/{page.tsx,new/page.tsx,[id]/edit/page.tsx}`, tests alongside
- Modify: mock and http `jobs.ts`, contracts, `web/e2e/manifest.ts`

**Interfaces:**
- `JobService.employerJobs(companyId, status: JobStatus | null, page): Promise<{ page: Page<JobSummary & { status: JobStatus; applicantCount: number }>; counts: Record<JobStatus, number> }>`, `.getForEdit(companyId, jobId): Promise<JobDetail | null>` (null when not owned), `.saveDraft(companyId, jobId: string | null, step: PostStep, values): Promise<JobDetail | FormState>`, `.submit(companyId, jobId): Promise<JobDetail | FormState>` (`pending_review` unless company verified, then `live`; email and phone verification required), `.close`, `.renew`, `.duplicate` `(companyId, jobId): Promise<JobDetail | null>`.
- `PostStep = "details" | "requirements" | "pay" | "preview"`. Draft autosave debounced 1500 ms via `saveDraftAction`; preview renders `JobCard` and the detail body.

- [ ] **Step 1: Write failing tests:** `unverified company submit goes pending_review, verified goes live`; `each step validates required fields`; `autosave keeps values and shows saved`; `preview renders public job card`; `status tabs show counts`; `close renew duplicate change state`; `editing another companys job is 404`; `viewer cannot post or submit`; `job title with script escaped in employer list`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: post a job end to end as unverified and verified employer; status tabs; at 390 px.**
- [ ] **Step 6: Commit** `feat(web): employer jobs and posting stepper`.

---

### Task 14: Applicant pipeline, application review, candidate search (M07 to M10)

**Files:**
- Create: `web/src/features/pipeline/{actions.ts,Board.tsx,TableView.tsx,StageSelect.tsx,NoteList.tsx}`, `web/src/features/candidates/{Upsell.tsx,CandidateFilters.tsx}`, pages `web/src/app/(app)/employer/{jobs/[id]/applicants/page.tsx,applications/[id]/page.tsx,candidates/page.tsx,candidates/[handle]/page.tsx}`, tests alongside
- Modify: mock and http `applications.ts`, `employers.ts`; contracts; `web/e2e/manifest.ts`

**Interfaces:**
- `ApplicationService.pipeline(companyId, jobId): Promise<Record<Exclude<ApplicationStatus, "withdrawn">, Application[]> | null>`, `.getForEmployer(companyId, id): Promise<Application | null>`, `.setStage(companyId, id, stage): Promise<Application | FormState | null>`, `.addNote(companyId, id, body): Promise<Note[] | FormState | null>`.
- `EmployerService.searchCandidates(companyId, filters: CandidateFilters, page): Promise<Page<EngineerProfile> | null>` (null without `can_search_candidates`; excludes `hidden`), `.getCandidate(companyId, handle): Promise<EngineerProfile | null>`.
- `?view=board|table`; stage change by select (drag optional, keyboard-equivalent); upsell links to `/billing/checkout/scale`.

- [ ] **Step 1: Write failing tests:** `pipeline groups by stage`; `stage change updates card`; `invalid stage is field error`; `note with script is escaped`; `other companys application is 404`; `viewer cannot change stage`; `no capability shows upsell linking to checkout`; `capability search excludes hidden profiles`; `candidate page respects visibility flags`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: board and table, stage change, application review with CV viewer, candidate search in both plan states.**
- [ ] **Step 6: Commit** `feat(web): applicant pipeline and candidate search`.

---

### Task 15: Admin (D01 to D10)

**Files:**
- Create: `web/src/contracts/admin.ts`, `web/src/mock/{services/admin.ts,fixtures/admin.ts}` (fill), http counterpart, `web/src/features/admin/{actions.ts,QueueRow.tsx,SampleChart.tsx}`, pages `web/src/app/(admin)/admin/{layout.tsx,page.tsx,verification/page.tsx,verification/[id]/page.tsx,moderation/page.tsx,moderation/[id]/page.tsx,users/page.tsx,users/[id]/page.tsx,audit-log/page.tsx,content/page.tsx,content/[slug]/page.tsx}`, tests alongside
- Modify: contracts `services.ts`, `endpoints.ts`; `web/e2e/manifest.ts`

**Interfaces:**
- `AdminService.dashboard(): Promise<AdminDashboard>` (figures with `sample: true`), `.queue(kind: "verification" | "moderation", page): Promise<Page<QueueItem>>`, `.getItem(kind, id): Promise<QueueItem | null>`, `.decide(actorId, kind, id, decision: "approve" | "reject" | "take_down", reason: string | null): Promise<QueueItem | FormState>`, `.users(q, page): Promise<Page<UserRow>>`, `.getUser(id): Promise<UserRow | null>`, `.setUserStatus(actorId, id, status: "active" | "suspended"): Promise<UserRow>`, `.audit(filters: { actor?: string; action?: string }, page): Promise<Page<AuditEntry>>`, `.contentPages(): Promise<ContentPage[]>`, `.saveContent(actorId, slug, body): Promise<ContentPage | FormState>`. Every mutating call appends an `AuditEntry`. Types `QueueItem`, `UserRow`, `AuditEntry`, `ContentPage`, `Report`, `AdminDashboard` in `admin.ts`.
- Each page and action calls `requirePermission(...)` per delta 5 rules; dashboard `requireAnyPermission()`.

- [ ] **Step 1: Write failing tests:** `permission mapping blocks missing permission` (page guard and middleware for each of the five); `dashboard requires any permission`; `reject requires reason`; `decision writes audit entry`; `suspend and restore user`; `content edit saves and site page reflects it` (`/about` shows new text); `admin pages forbidden for other roles`; `dashboard figures labelled sample data`.
- [ ] **Step 2: Run; expect failures. Step 3: implement (inline SVG charts). Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: each admin page at 1280 px, a queue decision at 390 px.**
- [ ] **Step 6: Commit** `feat(web): admin area`.

---

### Task 16: Email templates (9)

**Files:**
- Create: `web/src/emails/{Layout,Welcome,VerifyEmail,ResetPassword,ApplicationReceived,ApplicationStatus,JobAlertDigest,InterviewInvitation,EmployerDecision,JobExpiring,index}.tsx`, `web/src/app/dev/emails/[name]/route.ts`, `web/scripts/emails-export.mjs`, `web/src/emails/emails.test.tsx`
- Modify: `web/package.json` (`@react-email/components`, script `emails:export`), `web/src/app/dev/page.tsx` (links)

**Interfaces:**
- `EMAIL_NAMES` (the nine kebab names); `renderEmail(name: EmailName, props: EmailProps[name]): Promise<{ subject: string; html: string; text: string }>`; throws `Error("unknown email: <name>")`. `PREVIEW_PROPS` per email. Dev route returns HTML (`?format=text` for text), 404 unless MOCK. Export writes `emails-dist/<name>.{html,txt}` with `{{prop}}` placeholders.

- [ ] **Step 1: Write failing tests:** `every email renders subject html and text`; `user name with tags is escaped`; `digest has unsubscribe link`; `html has no script or external stylesheet link`; `unknown email throws`.
- [ ] **Step 2: Run; expect failures. Step 3: implement (inline styles, Demo A colours). Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: preview each email at 390 and 600 px.**
- [ ] **Step 6: Commit** `feat(web): transactional email templates`.

---

### Task 17: PWA, caching headers and budgets

**Files:**
- Create: `web/public/sw.js`, `web/src/app/manifest.ts`, `web/src/app/offline/page.tsx`, `web/src/components/layout/SwRegister.tsx`, `web/public/icons/{192,512}.png`, `web/src/sw.test.ts` (loads `public/sw.js` in a fake SW global), `web/e2e/pwa.spec.ts`
- Modify: `web/src/app/layout.tsx`, `web/scripts/check-budgets.mjs` (per-route table output), `web/package.json` (`verify` script: typecheck, lint, test, build, check:budgets, check:secrets)

**Interfaces:**
- `sw.js` rules exactly per delta section 8. Clear message: `{ type: "clear" }`, sent by `SwRegister` when the URL has `signed_out=1`.

- [ ] **Step 1: Write failing tests:** `manifest has name, icons, start_url, display standalone`; `sw denies every listed prefix, api, RSC and _rsc requests and non-GET`; `sw caches job page only with x-ec-public header`; `sw clear empties page cache`; `offline page renders`; Playwright `signed-in responses are private no-store on /jobs and /me` and `anonymous /jobs/<slug> has x-ec-public`; `npm run verify` passes (budgets and secrets).
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: install data present; offline in the pane, a viewed job page loads and `/me` does not; after logout the page cache is empty. Run Lighthouse mobile on `/`, `/jobs`, one job; record LCP in the commit message.**
- [ ] **Step 6: Commit** `feat(web): offline support, cache headers and budget checks`.

---

### Task 18: End-to-end flows, dead links and accessibility sweep

**Files:**
- Create: `web/e2e/{flows.spec,links.spec,a11y.spec}.ts`; dev dependency `@axe-core/playwright`

**Interfaces:**
- Consumes: `e2e/manifest.ts`, `e2e/helpers.ts` (`loginAs`).

- [ ] **Step 1: Write the specs.** `flows`: engineer registers, verifies, completes profile to 60 percent, applies, sees it in My applications; employer registers, completes setup, posts a job, sees it pending review; employer messages an applicant and the engineer replies; admin approves a verification; session cleared mid-flow then a Server Action redirects to `/login?next=` (Review Focus 3). `links`: for each manifest page per role, collect `a[href^="/"]` and `form[action^="/"]`, GET each unique path as that role, fail on 404 (`test_no_pending_links` equivalent). `a11y`: every manifest page for its role at 390 and 1280 px: no axe serious or critical violations, no horizontal scroll, every interactive element at least 44 px in its smaller dimension at 390 px.
- [ ] **Step 2: `npx playwright install chromium`; run `npm run e2e`; expect failures where the sweep finds real issues.**
- [ ] **Step 3: Fix each finding in components or pages (never by relaxing a check); rerun until green.**
- [ ] **Step 4: Commit** `test(web): end-to-end flows, dead links and accessibility sweep`.

---

### Task 19: Documentation and handoff

**Files:**
- Create: `web/scripts/gen-docs.mjs`, `web/docs/{README,architecture,contracts,auth,route-map,api-endpoints,backend-integration,design-system}.md`, `web/scripts/gen-docs.test.ts`
- Modify: root `README.md` (link `web/docs/README.md`, say `frontend/` is the Flask reference)

**Interfaces:**
- `node scripts/gen-docs.mjs [--check]` writes (or verifies, exit 1 on drift) `route-map.md` (from `ROUTES` and `ROUTE_RULES`: name, path, guard) and `api-endpoints.md` (from `ENDPOINTS`: method, path, auth, request and response types, linked to the interface doc comment). Hand-written: `README.md` (run, env vars, demo accounts and the dev-only password `engineers-demo`, `/dev`), `architecture.md` (delta sections 4 and 11), `contracts.md` (types and services overview, camelCase, money and dates), `auth.md` (delta 5), `backend-integration.md` (order: auth, jobs, profiles, applications, employers, messaging, notifications, uploads, plans, admin; switch `SERVICES=http`; definition of done per service: its smoke and api cases pass against the http implementation; the payments hand-off at `/billing/checkout/<plan>`), `design-system.md`.

- [ ] **Step 1: Write failing tests:** `route map is fresh` (runs `--check`); `api doc lists every endpoint row`; `README lists every demo account`.
- [ ] **Step 2: Run; expect failures. Step 3: implement the generator and write the documents. Step 4: run; expect pass.**
- [ ] **Step 5: Verify: from a clean clone, `cd web && npm ci && npm run dev` per README; site starts with no backend.**
- [ ] **Step 6: Commit** `docs(web): generated route map, API endpoints and handoff guide`.

---

## Self-review notes

- **Spec coverage:** delta 3 stack: Task 1; delta 4 seam: Tasks 2 and 19 (endpoint table per task); delta 5 auth and security: Tasks 5 and 7, area tasks re-guard; delta 6 forms and interactivity: Task 4 (filters, aria-live, focus), Tasks 7 to 15; delta 7 SEO and statuses: Tasks 4 (JSON-LD, 410), 5 (403), 6 (sitemap, robots, errors); delta 8 uploads Task 8, PWA Task 17, emails Task 16, dev tools Task 5; delta 9 testing: Tasks 1, 5, 18; delta 10 budgets: Tasks 1 and 17; base spec section 6 groups P (4, 6, 8), A (7), E (8 to 11), M (11 to 14), D (15), X (16).
- **Early running site:** `npm run dev` works from Task 1 (home shell); home, jobs list and job detail with real mock data land in Task 4; login and saving in Task 5.
- **Ledger carry-overs:** toggleSaved live-only rule (Task 4 contract and tests); CSRF on expired session (Review Focus 3, Tasks 5, 11, 18); login redirects signed-in users (Task 7); rate limit expiry with injectable clock (Task 5); accent-dark buttons, 720-1024 px nav, 44 px footer links, Escape focus return, non-empty h1, admin nav fail-closed (Task 3).
- **Type consistency:** `CurrentUser`, `Role`, `CompanyRole`, `AdminPermission` (Task 2); `JobSummary`, `JobDetail`, `JobFilters`, `JobStatus` (Task 4); `Company`, `EngineerProfile`, `Completeness`, `ProfileStep`, `Plan` (Task 6); `Application`, `ApplicationStatus`, `Note`, `UploadKind` (Task 8); `Interview`, `ThreadSummary` declared Task 9, completed Task 11; `FormState` everywhere from Task 2.
