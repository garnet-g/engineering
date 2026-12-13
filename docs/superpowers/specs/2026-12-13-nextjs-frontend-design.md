# Engineers Co: Frontend Design, Next.js delta

Status: approved direction (user, 2026-12-13). Delta to `2026-12-12-frontend-design.md` (below "the base spec"). Where this document is silent, the base spec applies.
Date: 2026-12-13

## 1. Why this exists

The user moved the frontend from Flask + Jinja2 + HTMX to React and Node.js. The Flask work on branch `frontend-build` (`frontend/`) stays untouched as a reference for finished behaviour. The new app lives in `web/` on branch `nextjs-build`.

## 2. Carries over unchanged (by base-spec section)

- 1 Intent, except the stack sentence. 2 Goals, non-goals and anti-goals, with "JavaScript-heavy single-page app" now read as "client-rendered app": pages render on the server, client code is small islands.
- 3 Constraints: mobile-first, low bandwidth, no third-party fonts, scripts or analytics; Kenya Data Protection Act screens.
- 5.3 Auth rules: cookie flags, logout is POST, `next` only relative, the `current_user` field list (now the `CurrentUser` type), roles, employer sub-roles, admin permissions and their mapping to D01-D10, verification gates, all flows and gating rules.
- 5.4 View-model list, money, time and document conventions, privacy and visibility rules.
- 5.5 Interactions table (as behaviour; transport changes, section 6 below), upload kinds, sizes and types, error pages 403, 404, 410, 429, 500, maintenance.
- 5.6 Mock host behaviour: in-memory state, reset, dev toolbar, the eight scenarios, demo accounts.
- 5.7 Plans table, capabilities-not-names gating, payments out of scope. Every upgrade button links to `/billing/checkout/<plan>`, a stub page saying "payments are handled by the billing service". M-Pesa and Visa are the payments developer's. No Stripe, no billing pages in the app shells.
- 5.8 Offline scope, with section 10 below.
- 6 Page inventory: every route path and ID (P01-P12, A01-A12, E01-E12, M01-M11, M16, D01-D10, X emails). The Flask endpoint names (`jobs.detail`) are kept as route names in `src/lib/routes.ts`.
- 7 Layouts and screen sketches. 8 Design system (tokens, type, shape, components list, icons, motion, copy rules). 9 Documentation intent. 12 Calls, except the ones replaced here.
- Ledger rulings that still bind: primary buttons and active-tab text use accent dark `#c4460f` (white on `#e4581b` fails AA); "For employers" links to pricing, footer "Verification" to `/help`, settings links default to tab `account`; a signed-in user visiting `/login` is redirected to their dashboard; saving a job is refused unless the job is live; mock rate limit expires.

## 3. Stack

- Next.js 15 (pin `15.5.x`), App Router, React 19, TypeScript `strict` plus `noUncheckedIndexedAccess`. Node 24, npm 11 on Windows; every npm script is cross-platform (Node scripts in `.mjs`, no `rm -rf`, no inline `VAR=x`).
- Tailwind CSS 3.4 with PostCSS. Tokens ported verbatim from `frontend/tailwind.config.js` (colours incl. muted, accent dark/deep/soft, teal, success, warning, danger; fonts; radius `card` 20 px, `btn` 12 px; `shadow-card`; screens `sm 640, md 720, lg 1024, xl 1280`).
- Fonts: Bricolage Grotesque and DM Sans latin woff2 files copied from `frontend/app/static/fonts/` and loaded with `next/font/local` (no Google CDN, `display: swap`, CSS variables).
- No component library. The components list (base spec 8) is about 25 small components; a library would add JS and fight the Demo A look. Icons: one inline SVG sprite.
- Server components by default. `"use client"` only for: filter bar, mobile filter sheet, modal, menu, toast, show-password, countdowns, upload field, stepper autosave, message composer and polling, badge polling, pipeline drag, service-worker registration.
- Validation: `zod` (shared by Server Actions and, where useful, client hints). Session: `iron-session`. Emails: `@react-email/components`. Tests: Vitest, React Testing Library, Playwright, `@axe-core/playwright`.

## 4. The seam

```
Browser
  | HTML (RSC) + Server Actions + 3 small JSON route handlers
Next.js server (web/)          <- frontend owns pages, actions, route names
  | getServices()
Service interfaces (src/contracts/)   <- THE CONTRACT
  |-- mock (src/mock/, in-process, in-memory store)
  '-- http (src/http/, calls the backend REST API at API_BASE_URL)
```

- `web/src/contracts/` holds TypeScript types mirroring the Python models (`Money`, `Page<T>`, `FormState`, `CurrentUser`, `JobSummary`, `JobDetail`, `JobFilters`, `Company`, `EngineerProfile`, `Application`, `Thread`, `Message`, `Interview`, `Notification`, `Plan`, admin types) and one interface per service (`AuthService`, `JobService`, `ApplicationService`, `ProfileService`, `EmployerService`, `MessagingService`, `NotificationService`, `UploadService`, `PlanService`, `AdminService`). Every method is `async` and has a doc comment stating inputs, outputs, errors and who may call it.
- Field names are camelCase. Times are ISO 8601 UTC strings (serialisable to client components). Money is `{ amount: number; currency: string }`, amount in whole units.
- `getServices(): Promise<Services>` in `src/services/index.ts` (`server-only`). `SERVICES=mock` (default in dev) builds mock services bound to the request's scenario flags and clock; `SERVICES=http` builds http services bound to the session's backend token. Pages, layouts and actions never import `src/mock` or `src/http` directly (lint rule).
- Mock mode runs in-process inside the Next.js server. The store is a module singleton on `globalThis` (survives dev hot reload, shared by middleware and render), seeded from fixtures ported from `frontend/app/services/mock/fixtures/` with the same ids and slugs. `POST` action on `/dev` resets it.
- `src/contracts/endpoints.ts` is the REST table: one row per service method (`method`, `path`, request type, response type, auth). The http services are thin `apiFetch` calls built from it. `docs/api-endpoints.md` is generated from it, so the backend developer can implement the API without reading our code. A test fails if a service method has no row.
- The http client sends `Authorization: Bearer <backend session token>` from the sealed session, `cache: "no-store"` for every user-scoped call, and maps API 401 to "session ended" (sign-out and login redirect), 404 to `null`, 422 to `FormState` errors.

## 5. Auth and security

- Session: `iron-session` sealed cookie `ec_session` (HttpOnly, SameSite=Lax, Secure unless `NODE_ENV=development` or test, path `/`, max age 7 days). Chosen over `jose` because it gives sealed (encrypted and signed) cookies with an App Router `cookies()` API and nothing to assemble. The cookie holds only `{ sid, userId, pendingUserId?, csrf, issuedAt }`. User data is always re-read through `AuthService.getUser`, so revocation works. In http mode `sid` is the backend's session token.
- `SESSION_SECRET` (at least 32 chars) is required unless `MOCK=1`, where a random per-process secret is generated. Missing in production: start-up throws.
- Rotation: login, 2FA completion and role completion destroy the old `sid` and issue a new one and a new `csrf`. Logout is a Server Action form (POST), destroys the session, redirects to `/?signed_out=1`.
- CSRF: Server Actions rely on Next's built-in Origin/Host check; `serverActions.allowedOrigins` is set only from env `ALLOWED_ORIGINS` (empty by default). Non-action POST route handlers (`/api/uploads/sign`, mock upload PUT) require same Origin and header `x-csrf-token` equal to the session's `csrf` (exposed through `<meta name="csrf-token">`). GET never mutates.
- Middleware (`src/middleware.ts`, `runtime: "nodejs"`) is the first gate: matcher covers everything except `/_next/static`, `/_next/image`, `/fonts`, `/favicon.ico`, `/sw.js`, `/manifest.webmanifest`. Rules live in one table `ROUTE_RULES` (`src/lib/auth/rules.ts`): `/me` engineer; `/employer` employer; `/admin` admin with any permission, and `/admin/verification` verify, `/admin/moderation` moderate, `/admin/users` users, `/admin/content` content, `/admin/audit-log` audit; `/jobs/<slug>/apply` engineer; `/dev` only when `MOCK=1` (else 404). Anonymous: redirect to `/login?next=<path>`. Wrong role: rewrite to `/forbidden` with status 403. Middleware also sets `Cache-Control: private, no-store` on every response for a request carrying `ec_session`.
- Second gate: every page, layout and Server Action under a guarded area calls `requireUser()`, `requireRole(...)`, `requireCompanyRole(...)` or `requirePermission(...)` (`src/lib/auth/guards.ts`). Middleware is never the only check (matcher gaps, Server Actions posting to any path).
- Records owned by someone else: the service returns `null`, the page calls `notFound()` (404, never 403).
- `safeNext(target, fallback)` ports `frontend/app/guards.py` exactly: string, non-empty, at most 2048 chars; single leading `/`; not `//` or `/\`; no backslash anywhere; no scheme or host; only printable characters (no C0/C1 controls, DEL, U+2028, U+2029); re-checked after each of up to three percent-decodes. Used for `next`, Referer-derived returns and every redirect built from input.
- Client fetches (badge poll, thread poll, upload sign) go through `fetchJson()`. A 401 JSON response `{ login: "/login?next=..." }` makes it navigate to that URL after passing it through `safeNext`. A Server Action whose session has ended calls `redirect(loginUrl(next))`, `next` coming from a hidden `next` field or a same-origin Referer, through `safeNext`.
- Rate limit (mock): 5 failed attempts per identifier in 15 minutes, then `rate_limited` with `retryAfter` seconds; `RateLimiter` takes an injectable `now: () => number`; entries expire.
- Secrets never reach client bundles: no `NEXT_PUBLIC_` variables at all; `server-only` import in `src/services`, `src/http`, `src/mock`, `src/lib/auth`; a build check greps `.next/static` for `SESSION_SECRET`, `API_BASE_URL` values and `engineers-demo`.
- Personalised responses are never cached in a shared cache: pages under `(app)` and `(admin)` are `dynamic = "force-dynamic"`; no `unstable_cache` or `fetch` cache on user-scoped data.

## 6. Forms and interactivity (replaces base spec 5.5 transport)

- Every form is a Server Action used with `useActionState`; input parsed by a zod schema; returns `FormState` (`{ status: "idle" | "error" | "ok"; values; errors; formErrors; message? }`). Forms work without JavaScript (plain POST to the action).
- Partials are gone. Search, filter, sort and paginate are URL-driven: the `/jobs` server page reads `searchParams` through `parseJobFilters` (port of `JobFilters.from_args`, never throws). The filter bar is a GET form enhanced by a client island that calls `router.push` inside `startTransition` (no full reload, shareable URL).
- Accessibility: after a client navigation that changes results, focus moves to the results heading (`tabIndex=-1`), and an `aria-live="polite"` region announces "N jobs found". Pending state shown with `aria-busy`. Toasts use `role="status"`. Modal and menu trap and return focus; Escape closes and returns focus to the trigger.
- Polling: thread every 15 s and badge every 120 s while `document.visibilityState === "visible"`, via `GET /api/threads/<id>/messages?after=<id>` and `GET /api/notifications/badge`.

## 7. SEO and status codes

- `generateMetadata` on every public page: title, description, canonical from `SITE_URL`, Open Graph. `/jobs` with filters other than discipline and location is `noindex, follow`.
- Job detail renders JobPosting JSON-LD via `<script type="application/ld+json">` with `JSON.stringify(data).replace(/</g, "\\u003c")`. `description_html` (sanitised by the backend; mock fixtures are trusted) is the only `dangerouslySetInnerHTML` outside JSON-LD; a lint test enforces this.
- `app/sitemap.ts` (public static pages, live jobs, companies, discipline and location pages) and `app/robots.ts` (disallow `/me`, `/employer`, `/admin`, `/dev`, `/api`).
- 404: `notFound()` and `app/not-found.tsx`. 410: App Router pages cannot set a status, so middleware asks `JobService.status(slug)` for `/jobs/<slug>` and, for `expired | closed | removed`, rewrites to `/jobs/<slug>/gone` with status 410 (the gone page shows similar live jobs and is `noindex`). The same rewrite-with-status mechanism serves 403 (`/forbidden`), 429 and maintenance. 500: `app/error.tsx` and `global-error.tsx`; the `server_error` scenario throws in the services.

## 8. Uploads, PWA, emails, dev tools

- Uploads: `POST /api/uploads/sign` `{ kind, filename, size, contentType }` -> `{ url, fields, key }` or 422 `{ error }`; client PUTs to `url`, then puts `key` into a hidden field. Mock serves `PUT /api/mock-upload/<key>`. Kinds, types (pdf, png, jpg, webp) and 10 MB limit as base spec. Documents are shown only through `signedUrl` values.
- PWA: `app/manifest.ts` and a hand-written `public/sw.js` (no Workbox). Caches `/_next/static/*` and fonts; caches `/jobs/<slug>` documents only when the response carries `x-ec-public: 1` (set by middleware when there is no session); never caches non-GET, requests with an `RSC` header or `_rsc` param, `/api`, or the denied prefixes `/me /employer /admin /billing /login /register /verify /oauth /dev`; serves `/offline` for failed navigations; clears its page cache on `?signed_out=1`.
- Emails: React Email components in `src/emails/`, rendered with `render()` to HTML and `render(..., { plainText: true })` to text. Chosen over hand-written strings because escaping is React's, the plain-text twin comes from the same source, and inline-style helpers come with it. Dev preview at `/dev/emails/<name>`; `npm run emails:export` writes `emails-dist/<name>.html|.txt` with `{{placeholder}}` props so a non-Node backend can send them.
- Dev tools at `/dev` (App Router ignores `_`-prefixed folders, so not `/_dev`): switch demo account (engineer, employer owner, employer recruiter, employer viewer, admin), set scenarios `email_unverified, phone_unverified, profile_low, twofa, rate_limited, expired_job, empty_lists, server_error` (cookie `dev_scenario`), reset store, email previews, styleguide at `/dev/styleguide`. Demo password `engineers-demo` exists only when `MOCK=1` and is listed on `/dev` and in the README.

## 9. Testing

- Vitest (node env for `src/lib`, `src/mock`, route handlers, middleware, actions; jsdom + RTL for components). Server components are tested by awaiting the component function and rendering the result; `next/headers` and `next/navigation` mocked by `test/next-mocks.ts`. Test helper `sessionCookieFor(account)` seals a real cookie.
- Playwright projects: `api` (no browser: status codes, redirects, headers per role, 410/403), `smoke` (walks `e2e/manifest.ts` logged out and per role, expected status per case, plus a check that every `page.tsx`/`route.ts` is in the manifest or `EXEMPT`), `links` (crawls rendered pages and fails on any internal link or form action that 404s, the `test_no_pending_links` equivalent), `flows` and `a11y` (axe, serious and critical fail; 390 and 1280 px; no horizontal scroll; 44 px targets at 390 px).

## 10. Budgets

- JS: Next 15 with React 19 ships about 100 KB gzip of shared runtime before any page code, so the base 100 KB target is not achievable. Budgets: public pages first-load JS at most 130 KB gzip; app and admin pages at most 170 KB; CSS at most 40 KB gzip. `scripts/check-budgets.mjs` reads `.next/app-build-manifest.json` after `next build` and fails over budget.
- LCP under 2.5 s on throttled 4G (Lighthouse mobile preset, `/`, `/jobs`, one job page), WCAG 2.1 AA, 44 px targets, reduced motion: unchanged.

## 11. Layout of `web/`

```
web/
  package.json  next.config.ts  tailwind.config.ts  postcss.config.mjs  tsconfig.json
  vitest.config.ts  playwright.config.ts  eslint.config.mjs  .env.example
  src/app/        (public) (auth) (app)/me (app)/employer (admin)/admin dev api  + sitemap, robots, manifest
  src/components/ ui, forms, cards, layout
  src/features/   one folder per domain: actions.ts, schemas.ts, components
  src/contracts/  types and service interfaces, endpoints.ts
  src/services/   getServices container
  src/mock/       store, fixtures, mock services, scenarios, rate limiter
  src/http/       apiFetch and http services
  src/lib/        routes, format (money, date, timeago, initials), auth (session, guards, safeNext, rules), csrf
  src/emails/     React Email templates
  e2e/            Playwright specs and manifest
  scripts/        check-budgets.mjs, check-secrets.mjs, gen-docs.mjs, emails-export.mjs
  docs/           README, architecture, contracts (generated api-endpoints), auth, route-map (generated), backend-integration, design-system
```

## 12. Calls made here (flag any you disagree with)

- `/dev` instead of `/_dev`.
- API JSON is camelCase, matching the TypeScript types with no mapping layer.
- Next.js is the BFF: the browser never calls the backend API directly.
- Middleware runs on the Node runtime so it can read the mock store and seal/unseal sessions.
- JS budget raised to 130 KB (public) and 170 KB (app) for the framework baseline.
- Admin dashboard charts remain inline SVG; no chart library.
