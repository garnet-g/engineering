# Engineers Co: Frontend Design

Status: draft for approval. Nothing in this document has been built.
Date: 2026-12-12

## 1. Intent

Engineers Co is a job platform for engineers (civil, electrical, mechanical, software and related) and the employers who hire them, aimed at Kenya and the wider African market. The backend is specified in `Backend Tech Stack - Engineers Job Platform.docx` (Flask 3, PostgreSQL, Redis, Celery) and the frontend approach in `Frontend Tech Stack - Engineers Job Platform.docx` (server-rendered Jinja2, HTMX, Alpine.js, Tailwind).

This design covers the whole frontend: every page, how pages connect, how login works, and the exact seam where a separate backend developer plugs in. The frontend is built first against mock data so the entire site is clickable before any backend exists. Visual direction is Demo A (warm, image-led, rounded, "Airbnb-style"), already prototyped in `design/demo-a-warm.html`.

Why it is built this way: the backend is another developer's job. The frontend has to be finished, documented and testable on its own, and swapping mock data for real data must not require changing a single template.

## 2. Goals, non-goals, anti-goals

Goals
- Every page in section 6 exists, works on a phone and a desktop, and has its empty, loading and error states.
- The site runs with `flask run` and no backend, using mock services, and a reviewer can switch between engineer, employer and admin views.
- A written contract (section 5) tells the backend developer exactly which routes, form fields, template data and partial responses they must provide.
- Pages meet the budgets in the frontend tech document (under 100 KB JS and 40 KB CSS compressed, LCP under 2.5 s on throttled 4G).
- WCAG 2.1 AA, keyboard usable, 44 px touch targets.
- Documentation ships in the repo and is generated or checked where it could drift (route map, view-model reference).

Non-goals
- Backend logic, database, real email or SMS, real file storage, real search.
- **Payments and billing.** The payment gateway (M-Pesa and Visa card), checkout, payment status, subscriptions and invoices belong to the payments developer. The frontend builds none of it. It only shows plans on the Pricing page and links to one external endpoint, `billing.checkout` (section 5.7).
- The mobile app. (It consumes `/api/v1`, which is the backend developer's work.)
- Real AI matching. A "Recommended for you" slot and a "why this matches" line are designed and fed by mock data only.
- Swahili copy. Strings are i18n-ready (`_()`), English only at launch.
- Real analytics charts. Admin analytics use static mock figures drawn with inline SVG, no chart library.

Anti-goals (a failure even if it technically works)
- A JavaScript-heavy single-page app.
- Templates that only work with mock data shapes the backend developer was never told about.
- Pages that look machine-generated: gradient headline text, two-tone headlines, "New" announcement pills, glow and dot-grid backgrounds, invented statistics on the landing page. Copy is plain and about the work.
- Per-page one-off styling instead of shared components.

## 3. Constraints

- Server-rendered Jinja2 inside a Flask 3 app, as both tech documents specify. HTMX and Alpine.js only for interactivity. Tailwind CSS for styling.
- The backend developer owns the real Flask app. Our templates, static files and contracts must drop into it unchanged.
- Dev machine is Windows with Python 3.14 and Node 24. Target runtime is Python 3.12, so code must work on 3.12 and later.
- Mobile-first, low bandwidth: no web fonts from third parties, no large libraries, images through the CDN in production.
- Privacy: Kenya Data Protection Act, 2019 (consent, visibility controls, data export and delete screens exist as UI).

## 4. Approaches considered

Decided with the user on 2026-12-12.

| Approach | Trade-offs | Outcome |
|---|---|---|
| Standalone Node frontend (Astro) calling `/api/v1` | Clean split and testable here; but contradicts both tech documents, needs the server-rendering done in Node, and the backend would have to expose every page's data as JSON | Not chosen |
| Jinja2 templates in a Flask app (the documents' plan) | Matches both documents, best SEO and lowest JS; but the frontend is coupled to Flask and needs a host app to run | **Chosen** |

To remove the coupling cost, the frontend ships its own small Flask host app with mock services (section 5.1). The backend developer replaces the mock services with real ones. Templates never change.

## 5. Architecture and integration

### 5.1 The seam

Everything the frontend needs from the backend goes through one layer: **service interfaces**. Routes are thin, call a service, and render a template with a documented context. The frontend ships two implementations: `mock` (fixtures, in this repo) and, later, `real` (the backend developer's).

```
Browser
  |  HTML + HTMX fragments
Flask routes (blueprints, thin)        <- frontend owns the route names and signatures
  |
Service interfaces (typing.Protocol)   <- THE CONTRACT: frontend defines, backend implements
  |-- mock services (frontend, fixtures)
  '-- real services (backend dev: SQLAlchemy, Celery, storage, email ...)
```

Contract artefacts, all in the repo:
- `contracts/models.py`: dataclasses for every view-model (section 5.4).
- `contracts/services.py`: one Protocol per domain (`AuthService`, `JobService`, `ProfileService`, `EmployerService`, `ApplicationService`, `MessagingService`, `PlanService` (read-only plans), `NotificationService`, `UploadService`, `AdminService`) with docstrings stating inputs, outputs, errors and who may call each method.
- A switch in config, `SERVICES=mock|real`, picks the implementation at app start.
- A generated route map (`docs/route-map.md`, built from `flask routes`) so endpoint names and URLs cannot drift.

How the backend developer integrates. The primary deliverable is **templates, static files and the contract**, not our Python. The backend developer writes their own routes, forms and guards and renders our templates. So the contract has to be strong enough to build against without reading our code:

- Endpoint names are fixed. Every `url_for('jobs.detail', slug=...)` in a template must resolve, so the backend developer must register the endpoint names in section 6 (the generated `route-map.md` lists them with their arguments).
- Every template documents the context it needs in a header comment (`{# context: job: JobDetail, form: FormState #}`). `scripts/gen_docs.py` collects these into `docs/integration-contract.md`.
- A test renders every template against the mock data and fails if a template reads a context key its header does not declare.
- Form field names and filters (`money`, `date`, `timeago`, `signed_url`) are listed in the contract. The filters ship as a small Flask extension, `frontend.filters`, that they register.

Our blueprints, forms and guards in `frontend/app` are a **reference implementation** that the mock host uses. The backend developer may import them if they like, but nothing requires it. They implement `contracts/services.py` and set `SERVICES=real`, or write their own routes against the same endpoint names.

### 5.2 Repository layout

```
frontend/
  app/
    __init__.py             create_app() factory, config, error handlers
    blueprints/             one package per domain, routes + forms only
      site/ home/ auth/ jobs/ employers/ profiles/ messaging/ billing/ (pricing page only)
      notifications/ admin/
    services/mock/          mock implementations + fixtures (fictional data)
    templates/
      layouts/              base, public, app (dashboard shell), admin, auth, email
      components/           macros: button, field, job_card, badge, pagination ...
      partials/             HTMX fragments (named in section 5.5)
      <blueprint>/          one folder per domain
      emails/
    static/
      css/ (built)  js/ (htmx, alpine, app.js)  fonts/  img/  manifest + sw.js
  contracts/                models.py, services.py
  tests/                    route smoke tests, template lint
  scripts/                  gen_docs.py (route map, model reference)
  docs/                     see section 9
  package.json              Tailwind CLI only
  requirements.txt
```

Blueprint names follow the backend document (auth, profiles, employers, jobs, search, messaging, billing, admin, notifications). The frontend's `billing` blueprint holds only `billing.pricing`; `billing.checkout` is provided by the payments developer. Two additions: `site` (static and marketing pages, no data) and `home`. `search` is folded into `jobs` because the listing page is the search page. The `api` blueprint is not ours.

### 5.3 Authentication

The web app uses server-side sessions (Flask-Login) as the backend document says. The frontend's job is the screens, the guards and the cookie and CSRF conventions.

Session and CSRF
- One session cookie: HttpOnly, Secure, SameSite=Lax. The frontend never reads or stores tokens. No tokens in local storage.
- Every form includes `{{ csrf_token() }}`. HTMX requests send it as `X-CSRFToken` through `hx-headers` on `<body>`.
- Logout is a POST.
- The `next` parameter is only honoured when it is a relative path on this site.

What every template can read (context processor, the `current_user` contract)
```
current_user.is_authenticated        bool
current_user.id, .name, .initials, .avatar_url
current_user.role                    'engineer' | 'employer' | 'admin' | 'partner'
current_user.email_verified, .phone_verified
current_user.company (employer only) {id, name, verified, plan}   plan: see section 5.7
current_user.company_role            'owner' | 'recruiter' | 'viewer' (employer only)
current_user.plan                    'free' | 'premium' (engineer)
current_user.permissions             list of admin permissions (admin only), see below
current_user.unread_notifications, .unread_messages
```

Roles and guards
- Decorators `login_required`, `role_required('engineer')`, `verified_employer_required`, `admin_permission('moderate')`. A failed guard redirects an anonymous user to `/login?next=...` and shows the 403 page to a signed-in user with the wrong role.
- Navigation and dashboards are chosen by `current_user.role`. One account has one role at launch (the optional training-partner role has no UI in this phase).
- Employer team sub-roles: **owner** (everything, team), **recruiter** (jobs, applicants, messages, candidates), **viewer** (read only). The UI hides what a role cannot do using `current_user.company_role`, and the backend enforces it.
- Admin permissions (`current_user.permissions`): `verify` (D02, D03), `moderate` (D04, D05), `users` (D06, D07), `content` (D09, D10), `audit` (D08). D01 needs any of them.
- Verification gates: **email** blocks applying, messaging and publishing. **Phone** blocks SMS alerts and employer publishing only.

Flows (screens in section 6, group A)

```
Register -> choose role -> role form -> POST register
  -> "check your email" page (resend with 60 s countdown)
  -> click link /verify/email/<token> -> phone OTP page (6 digits, resend countdown)
  -> onboarding: engineer -> /me/profile, employer -> /employer/setup

Login (email or phone + password)
  -> if 2FA on: /login/2fa (TOTP) -> /next or role dashboard
  -> wrong password: same screen, generic error, no hint which field
  -> too many attempts: 429 message with wait time

Social login (Google, LinkedIn): button -> GET /oauth/<provider> (backend)
  -> callback sets session
  -> new user: /register/complete (choose role, accept terms)
  -> existing user: /next or dashboard

Forgot password -> email link /reset-password/<token> -> set new password -> login
Session expired during an HTMX action -> backend replies 401 + HX-Redirect to /login?next=<current page>
```

Gating rules the UI must show
- Unverified email: banner on every app page with a resend button. Applying and messaging are blocked until verified.
- Engineer applying: must be signed in, email verified, profile at least 60 percent complete. Otherwise the apply page explains what is missing and links to it.
- Employer: can register, set up the company and draft jobs immediately. Publishing needs company verification. States: `draft -> pending_review -> live -> expired | closed | rejected`.
- Admin: 2FA is required and the login screen says so.
- Mobile app uses JWT on `/api/v1`. That is outside this frontend.

### 5.4 Data contracts (view-models)

Defined in `contracts/models.py`, documented in `docs/integration-contract.md`. Templates read only these.

| Model | Used by | Key fields |
|---|---|---|
| `Page[T]` | every list | `items, page, per_page, total, pages` |
| `JobSummary` | cards, lists, alerts | `id, slug, title, company{name,slug,logo,verified}, location, remote, type, discipline, salary_min, salary_max, currency, posted_at, expires_at, saved(bool)` |
| `JobDetail` | detail, edit | `JobSummary + description_html, responsibilities[], requirements[], skills[], registration_required, applicant_count, status, similar[]` |
| `JobFilters` | search | `q, discipline, location, type, remote, salary_min, salary_max, posted_within, sort, page` |
| `Company` | public page, setup | `id, slug, name, industry, size, website, logo, about, verified, open_jobs` |
| `EngineerProfile` | builder, public | `handle, headline, discipline, sub_discipline, years_experience, location, availability, expected_salary, bio, skills[], software[], experiences[], education[], certifications[], portfolio[], registration{body,number,verified}, completeness{percent,missing[]}, visibility` |
| `Application` | both sides | `id, job, engineer, status, cover_letter, cv{name,signed_url}, answers, notes[], timeline[], applied_at` |
| `Thread` and `Message` | messaging | `id, participants, job_ref, last_message, unread, messages[]{sender, body, sent_at}` |
| `Interview` | both sides | `id, application, scheduled_at, mode, link_or_place, status` |
| `Notification` | centre, bell | `id, kind, text, url, read, created_at` |
| `Plan` | pricing page, upsell states | `code, name, price, currency, features[], capabilities[]` |
| `FormState` | every form | `values, errors{field:[msg]}, form_errors[]` |
| `AuditEntry`, `QueueItem`, `UserRow`, `Report` | admin | as named |

Conventions: money as `{amount, currency}` formatted by a `money` filter (KES default); times are UTC ISO strings shown in Africa/Nairobi by `date` and `timeago` filters; file fields are storage keys and documents are shown through short-lived `signed_url` values, never public URLs.

**Privacy and visibility** (the service returns an already-filtered `EngineerProfile`; templates render whatever is present, so hidden fields are absent):
- `visibility` values: `public` (anyone), `employers` (signed-in verified employers only), `hidden` (not listed or searchable; employers see it only on applications the engineer sent).
- Per-field switches on E12 (privacy tab): show email, show phone, show expected salary, show current employer. Default is all off, so contact details are never public unless the engineer turns them on.
- An application always shows the applicant's full submitted profile to that employer.
- CV database search (M09, M10) lists only `public` and `employers` profiles.
- Download my data: a button queues the export, the page shows "we will email you a link", and the link expires after 7 days. Delete account: asks for the password, explains what is removed, and starts a 14-day grace period during which logging in cancels the deletion.

### 5.5 HTMX partials

Rule: a route returns a full page normally and only the fragment when the request has `HX-Request: true`. Fragments live in `templates/partials/`. Validation failures return the same form with status 422 and the errors; the frontend config swaps 422 responses.

| Interaction | Request | Response partial | Notes |
|---|---|---|---|
| Search, filter, sort, paginate | `GET /jobs?...` | `partials/job_results.html` | URL is pushed, so searches are shareable |
| Save or unsave job | `POST /jobs/<id>/save` | `partials/save_button.html` | also updates saved count |
| Quick apply | `POST /jobs/<slug>/apply` | redirect to confirmation | |
| Create or toggle alert | `POST /me/alerts`, `POST /me/alerts/<id>/toggle` | `partials/alert_row.html` | |
| Profile step autosave | `POST /me/profile/<step>` | `partials/profile_step.html` | shows saved tick and updates completeness |
| Move applicant to stage | `POST /employer/applications/<id>/stage` | `partials/pipeline_card.html` | drag or select |
| Add note | `POST /employer/applications/<id>/notes` | `partials/note_list.html` | |
| Send message | `POST /<role>/messages/<thread>` | `partials/message_bubble.html` | an open thread polls `GET .../<thread>/new?after=<id>` every 15 s while the tab is visible |
| Start a thread | `POST /employer/messages/new` | redirect to the thread | employers only, to an applicant of their job or, on a plan with CV access, to a candidate. Engineers cannot start threads (scam protection): they reply, and can write to an employer about a job they applied to |
| Mark notifications read | `POST /me/notifications/read` | `partials/notification_list.html` | bell count refreshed |
| Unread badge | `GET /notifications/badge` | `partials/badge.html` | on load and every 120 s while tab visible |
| Admin queue action | `POST /admin/.../decision` | `partials/queue_row.html` | |

File upload: the page calls `POST /uploads/sign` with `{kind, filename, size, content_type}` and gets `{url, fields, key}`, uploads directly to storage, then submits the form with the returned `key` in a hidden field. Kinds: `cv`, `certificate`, `logo`, `avatar`, `portfolio`, `attachment` (message attachments, pdf or image, 10 MB), `company_doc` (employer registration documents, private, visible to admins only). Mock host serves a local stand-in. Type and size are checked in the UI and again by the backend.

Errors: 403, 404, 410 (expired or removed job), 429, 500 and a maintenance page, all in the site layout with a path back to somewhere useful.

### 5.6 Mock host behaviour

- State is kept in memory for the running process, per signed-in demo account, with a `POST /_dev/reset` that restores the fixtures. An application you send shows in E04, a message shows in its thread.
- A dev-only toolbar (`/_dev`, off unless `MOCK=1`) switches demo accounts (engineer, employer owner, employer viewer, admin) and forces scenarios: email unverified, phone unverified, profile under 60 percent, 2FA on, rate-limited (429), expired job, empty lists, server error. Every state in section 6 is reachable from here without editing code.
- Mock accounts and their dev credentials are listed on the dev login page and in `docs/README.md`. They exist only in the mock host.

### 5.7 Plans, gating and the payments hand-off (placeholder values)

Payments and billing are out of scope. The frontend shows plans and gates features; it never takes money. Every upgrade or buy button is a link to `url_for('billing.checkout', plan=<code>)`. That endpoint, the whole checkout, the M-Pesa and Visa card flows, payment status, subscriptions and invoices are the payments developer's. The mock host registers a stub `billing.checkout` that shows a short "payments are handled by the billing service" page so links do not 404. The employer and engineer app shells have no billing pages.

| Plan code | Who | Price (KES) | Gates |
|---|---|---|---|
| `free` | engineer | 0 | Apply, save, alerts |
| `premium` | engineer | 500 per month | Profile boost, early access to new jobs, SMS alerts |
| `pay_per_post` | employer | 3,000 per job | One live job for 30 days, applicant pipeline |
| `growth` | employer | 12,000 per month | 5 live jobs, featured listing, message candidates |
| `scale` | employer | 30,000 per month | Unlimited jobs, CV database search (M09, M10), team of 10 |

The prices and limits are display fixtures. The templates read plan names, prices and feature lists from `Plan` objects and check gates through `current_user.company.plan` capabilities (`can_search_candidates`, `can_feature_jobs`), never plan names, so the business can change the table without touching templates.

### 5.8 Service worker and offline

Scope is deliberately small: a web app manifest (install to home screen), an offline fallback page, and caching of static assets and of **public** job pages the user has already viewed. It never caches authenticated pages (`/me`, `/employer`, `/admin`), never caches any POST or HTMX fragment, and clears its page cache on logout. This keeps shared devices safe and avoids stale CSRF tokens.

## 6. Page inventory

Notation: **Route**, **endpoint** (`blueprint.function`), **Who** (anon, eng, emp, admin, any), **Layout** (pub = public, auth, app = dashboard shell, adm). "Data" is the main view-model. "Goes to" lists the main links and actions out.

### Group P: public and marketing (layout pub)

| ID | Route | Endpoint | Who | Content and states | Data | Goes to |
|---|---|---|---|---|---|---|
| P01 | `/` | `home.index` | any | Headline and search pill, discipline row, Latest roles grid, Where the work is (cities), Hiring now (employers), Browse by discipline, slim employer strip | latest `Page[JobSummary]`, city counts, hiring companies | P02, P03, P05, P06, P08, A03 |
| P02 | `/jobs` | `jobs.list` | any | Filter chips and sheet, results grid, sort, pagination, empty state with "clear filters" and "create alert" | `Page[JobSummary]`, `JobFilters` | P03, E07 |
| P03 | `/jobs/<slug>` | `jobs.detail` | any | Banner, facts, description, requirements, skills, sticky apply card, employer card with verified badge, report listing, similar jobs. Expired variant (410 page with similar roles) | `JobDetail` | P04, P08, A01 |
| P04 | `/jobs/<slug>/apply` | `jobs.apply` | eng | Gate messages, CV choice (profile CV or upload), cover letter, extra questions, submit, then confirmation | `JobDetail`, `EngineerProfile`, `FormState` | E04, E02 |
| P05 | `/jobs/discipline/<d>` | `jobs.by_discipline` | any | Same as P02, preset filter, own title and intro text for SEO | as P02 | |
| P06 | `/jobs/location/<l>` | `jobs.by_location` | any | As P05 by location | as P02 | |
| P07 | `/companies` | `employers.directory` | any | Searchable employer grid | `Page[Company]` | P08 |
| P08 | `/companies/<slug>` | `employers.public` | any | Cover, about, verified status, open roles | `Company`, jobs | P03 |
| P09 | `/engineers/<handle>` | `profiles.public` | any | Public profile as the engineer allows. Hidden fields are absent, not blank. Contact button for verified employers only | `EngineerProfile` | M11 |
| P10 | `/pricing` | `billing.pricing` | any | Employer plans and engineer premium, feature comparison, FAQ, buttons link to `billing.checkout` (external) | `Plan[]` | A05, `billing.checkout` |
| P11 | `/about` `/contact` `/terms` `/privacy` `/help` | `site.*` | any | Static content. Contact has a form | `FormState` | |
| P12 | error pages | handlers | any | 403, 404, 410, 429, 500, maintenance | | P01 |

### Group A: authentication (layout auth)

| ID | Route | Endpoint | Content |
|---|---|---|---|
| A01 | `/login` | `auth.login` | Email or phone, password, show password, Google and LinkedIn buttons, forgot link, register link. Handles `?next` |
| A02 | `/login/2fa` | `auth.two_factor` | 6-digit TOTP, "use a recovery code" |
| A03 | `/register` | `auth.register` | Two large cards: I am an engineer, I am hiring |
| A04 | `/register/engineer` | `auth.register_engineer` | Name, email, phone, discipline, password with strength hint, terms and privacy consent |
| A05 | `/register/employer` | `auth.register_employer` | Contact name, work email, phone, company name, registration number, password, consent |
| A06 | `/register/complete` | `auth.complete` | After social login: choose role, accept terms |
| A07 | `/verify/email`, `/verify/email/<token>` | `auth.verify_email_pending`, `auth.verify_email` | Pending page with resend countdown. Success and expired-link states |
| A08 | `/verify/phone` | `auth.verify_phone` | 6-digit OTP, resend countdown, change number |
| A09 | `/forgot-password` | `auth.forgot` | Email or phone, neutral confirmation message |
| A10 | `/reset-password/<token>` | `auth.reset` | New password and confirm. Invalid token state |
| A11 | `POST /logout` | `auth.logout` | Redirect to P01 with a flash message |
| A12 | `/oauth/<provider>` and callback | backend | No template |

### Group E: engineer area (layout app, prefix `/me`, role eng)

| ID | Route | Endpoint | Content |
|---|---|---|---|
| E01 | `/me` | `engineer.dashboard` | Profile completeness card, new matching jobs, application status summary, upcoming interviews, unread messages |
| E02 | `/me/profile` | `profiles.overview` | Completeness meter, section list with status, "view public profile" and visibility toggle |
| E03 | `/me/profile/<step>` | `profiles.edit_step` | Steps: `basics`, `experience`, `education`, `skills`, `certifications`, `portfolio`, `preferences`. Each saves itself. Registration number and certificate upload live in `certifications` |
| E04 | `/me/applications` | `jobs.my_applications` | Status filter, list, withdraw |
| E05 | `/me/applications/<id>` | `jobs.my_application` | Timeline, job summary, messages, interview slot |
| E06 | `/me/saved` | `jobs.saved` | Saved jobs grid, remove, expired marker |
| E07 | `/me/alerts` | `jobs.alerts` | Alert list, create from filters, frequency, toggle, delete |
| E08 | `/me/messages` | `messaging.inbox` | Thread list, unread, search |
| E09 | `/me/messages/<id>` | `messaging.thread` | Conversation, composer, job context, attachments |
| E10 | `/me/interviews` | `messaging.interviews` | Upcoming and past, accept, propose another time |
| E11 | `/me/notifications` | `notifications.center` | Grouped by day, mark all read |
| E12 | `/me/settings/<tab>` | `profiles.settings` | Tabs: `account`, `privacy`, `notifications`, `security` (password, 2FA setup, linked accounts), `data` (download my data, delete account) |

### Group M: employer area (layout app, prefix `/employer`, role emp)

| ID | Route | Endpoint | Content |
|---|---|---|---|
| M01 | `/employer` | `employers.dashboard` | Active jobs, applicants waiting, verification status |
| M02 | `/employer/setup` | `employers.setup` | Checklist: company details, registration document, domain email, team. Shows verification state |
| M03 | `/employer/company` | `employers.company_edit` | Logo, about, industry, size, website, preview of public page |
| M04 | `/employer/team` | `employers.team` | Members table, invite, sub-role, remove |
| M05 | `/employer/jobs` | `employers.jobs` | Tabs by status (draft, pending, live, expired, closed), applicant counts, renew, duplicate, close |
| M06 | `/employer/jobs/new`, `/employer/jobs/<id>/edit` | `jobs.post_new`, `jobs.post_edit` | Stepper: details, requirements and skills, pay and type, preview, publish or submit for review. Draft autosave |
| M07 | `/employer/jobs/<id>/applicants` | `employers.pipeline` | Board (columns per stage) and table view, filters, bulk actions |
| M08 | `/employer/applications/<id>` | `employers.application` | CV and certificate viewer, profile summary, notes, stage control, message, schedule interview |
| M09 | `/employer/candidates` | `employers.candidates` | CV database search (plan gated, upsell state) |
| M10 | `/employer/candidates/<handle>` | `employers.candidate` | Candidate profile, contact |
| M11 | `/employer/messages`, `/employer/messages/<id>`, `/employer/interviews` | `messaging.*` | Same screens as E08 to E10 in the employer shell |
| M16 | `/employer/settings/<tab>` | `employers.settings` | Account, notifications, security |

### Group D: admin (layout adm, prefix `/admin`)

| ID | Route | Endpoint | Content |
|---|---|---|---|
| D01 | `/admin` | `admin.dashboard` | Sign-ups, jobs posted, applications, revenue (static mock figures, inline SVG) and queue counts |
| D02 | `/admin/verification` | `admin.verification_queue` | Employers and certificates awaiting review |
| D03 | `/admin/verification/<id>` | `admin.verification_review` | Documents side by side with submitted details, approve, reject with reason |
| D04 | `/admin/moderation` | `admin.moderation_queue` | Jobs pending review and reported listings |
| D05 | `/admin/moderation/<id>` | `admin.moderation_review` | Listing preview, reports, approve, reject, take down |
| D06 | `/admin/users` | `admin.users` | Search and filter |
| D07 | `/admin/users/<id>` | `admin.user` | Details, activity, suspend, restore |
| D08 | `/admin/audit-log` | `admin.audit_log` | Filterable log of admin actions |
| D09 | `/admin/content` | `admin.content` | Static page list |
| D10 | `/admin/content/<slug>` | `admin.content_edit` | Simple editor |

### Group X: email templates (`templates/emails/`)
Welcome, verify email, reset password, application received (employer), application status change (engineer), job alert digest, interview invitation, employer approved or rejected, job expiring. One shared HTML layout with inline CSS and a plain-text twin each.

Counts: about 60 routes, 12 groups of shared templates, 9 emails. Billing and payment pages (former E13 and M12 to M15) are not in scope.

## 7. Layouts and key screens

Layouts
- `public`: sticky header (logo, compact search, Browse jobs, For employers, Post a job, avatar or Log in), footer. Phone: logo and search, bottom tab bar (Explore, Saved, Messages, Profile).
- `auth`: centred card on a sand background, one task per screen, minimal chrome.
- `app` (engineer and employer): left sidebar on desktop, top bar with bell and avatar, bottom tab bar on phone. Calmer than the public pages: sand background, white cards.
- `adm`: same shell, denser tables, a visible environment and role strip.

Sketches of the screens that are not in Demo A

App shell and dashboard
```
+--------+--------------------------------------------------+
| logo   |  Dashboard                     (bell 3)  (WK)    |
| Home   +--------------------------------------------------+
| Jobs   |  [ Profile 82% ----------------  Finish -> ]     |
| Saved  |  New matches            Applications             |
| Apps   |  [card][card][card]     Submitted 3  Viewed 1    |
| Msgs   |                         Shortlisted 1            |
| Alerts |  Interviews this week   Messages                 |
| Settings|  Thu 10:00 Mara ...    Savanna Grid: ...        |
+--------+--------------------------------------------------+
```

Applicant pipeline (M07)
```
Senior Structural Engineer   [Board | Table]   [Filter] [Bulk v]
 New (6)        Reviewed (4)    Shortlisted (2)   Interview (1)   Rejected
+----------+   +----------+    +----------+      +----------+
| W. Kamau |   | A. Otieno|    | M. Njeri |      | J. Mwangi|
| 6 yrs EBK|   | 4 yrs    |    | 8 yrs EBK|      | Thu 10:00|
+----------+   +----------+    +----------+      +----------+
Stage change: menu on each card (drag is an enhancement, not required)
```

Profile builder step (E03)
```
Basics > Experience > Education > Skills > Certifications > Portfolio > Preferences
+-----------------------------------------+  +--------------------+
| Certifications                          |  | Profile 82%        |
| Registration body [EBK v]  No. [_____]  |  | Add 2 certificates |
| [+ Add certificate]  file: [Choose]     |  | to reach 100%      |
|                              Saved v    |  | Preview public     |
+-----------------------------------------+  +--------------------+
```

Messaging (E09, M11)
```
+-------------+---------------------------------------------+
| Savanna Grid|  Savanna Grid - Electrical Design Engineer  |
| Mara Struct.|  [ bubble ]            [ bubble ]           |
| Nyota Labs  |  Interview proposed: Thu 10:00 [Accept]     |
|             |  [ type a message...            ] [Send]    |
+-------------+---------------------------------------------+
```
On phones the list and the conversation are separate screens.

## 8. Design system

Taken from Demo A and applied to every page.

- Colour tokens: ink `#1d1a16`, background `#fffdf9`, sand `#f7f1e8`, line `#e9e2d8`, accent `#e4581b`, accent dark `#c4460f`, teal `#0f5b5c`, success `#1f7a4d`; error and warning to be defined with contrast checked.
- Type: Bricolage Grotesque (headings) and DM Sans (body), self-hosted woff2, latin subset, with system fallbacks.
- Shape: radius 20 on cards, 12 on buttons, pill search, soft shadow. Company imagery is the blueprint-grid gradient tile with the company initial (no stock photos).
- Components as Jinja macros: button, field (label, hint, error), select, checkbox, radio, chip, job card, company card, engineer card, verified badge, status pill, avatar, pagination, tabs, stepper, table, empty state, modal (Alpine), toast and flash, file upload, skeleton, price card. A `/styleguide` page, available in dev builds only, shows each one in every state.
- Icons: a small inline SVG sprite.
- Motion: one short page fade, hover lift on cards, honours reduced motion.
- Copy rules: plain language, no marketing filler, no invented numbers in production templates (mock numbers come from fixtures and are labelled as sample data in dev).

## 9. Documentation deliverables (`frontend/docs/`)

1. `README.md`: what this is, how to run it, how to switch roles in the mock host.
2. `sitemap-and-pages.md`: section 6 expanded, one entry per page with states.
3. `auth.md`: section 5.3 with the exact cookie, CSRF and flow rules.
4. `integration-contract.md`: services, view-models, partials, forms (field names), uploads, errors. The model reference is generated from `contracts/models.py` by `scripts/gen_docs.py`.
5. `route-map.md`: generated from `flask routes`.
6. `design-system.md`: tokens, components, usage rules.
7. `handoff-checklist.md`: the backend developer's list of what to implement, in a recommended order, with a definition of done for each service.

## 10. Build order and verification

| Step | Delivers |
|---|---|
| 0 Foundation | Scaffold, Tailwind build, vendored HTMX and Alpine, fonts, tokens, layouts, component macros, `/styleguide`, mock host, contracts, role switcher, smoke-test harness |
| 1 Public site | P01 to P12, SEO macros (JobPosting JSON-LD, Open Graph), error pages |
| 2 Auth | A01 to A12 with every state, guards, flash handling |
| 3 Engineer area | E01 to E12, apply flow, profile builder, uploads |
| 4 Employer area | M01 to M10 and M16, job posting stepper, pipeline |
| 5 Messaging and notifications | Threads, interviews, bell, notification centre |
| 6 Admin | D01 to D10 |
| 7 Emails, polish, docs | Email templates, accessibility and performance pass, final docs |

Verification at every step
- A pytest smoke test walks the generated route map for each role and fails on any non-expected status or Jinja error.
- Key pages checked in the browser at 390 px and 1280 px.
- From step 1, a budget check on CSS and JS size.
- From step 3, an axe scan and keyboard walk of the main flows.
- Playwright end-to-end flows (register, apply, post a job, pay in mock) are written at step 7.

## 11. Left to the builder

Exact Tailwind and HTMX versions (pinned), icon artwork, template file naming within the folders above, how fixtures are generated, chart rendering for the admin dashboard, the final error and warning colours, and the exact copy on empty states.

## 12. Calls I made (flag any you disagree with)

- Frontend lives in `frontend/` in this repo and ships its own Flask host app with mock services.
- `search` is part of `jobs`. `site` and `home` are added blueprints.
- No bundler: Tailwind CLI plus a small hand-written `app.js`. HTMX and Alpine are vendored, not loaded from a CDN.
- Fonts self-hosted; icons as inline SVG sprite.
- Notification badge refreshes on page load and every 120 s while the tab is visible, no websockets.
- Drag-and-drop on the pipeline is an enhancement over a menu, not the only way.
- One role per account at launch.
- Mock data uses fictional employers only.
- Integration is by templates, static files and contract (endpoint names, per-template context, form fields), with our Python as a reference implementation.
- Payments, billing and the gateway (M-Pesa and Visa) are out of scope. The frontend links to `billing.checkout` and builds no billing pages.
- Privacy defaults, data export and account deletion behaviour in section 5.4 are product defaults I chose; they are cheap to change.
- Plan codes, prices and gates in section 5.7 are display placeholders for the Pricing page and upsell states.
- Engineers cannot start message threads; employers can, to applicants or (with the right plan) candidates.
- Offline support is limited as described in section 5.8.
- Phone verification gates only SMS alerts and employer publishing.
