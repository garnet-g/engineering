# Engineers Co Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete Engineers Co frontend (about 60 pages, 9 emails) as Jinja2 templates with a mock Flask host, a written contract for the backend developer, and generated documentation.

**Architecture:** A Flask 3 host app in `frontend/` renders Jinja2 templates styled with Tailwind and enhanced with HTMX and Alpine. Routes are thin and get all data from service Protocols in `frontend/contracts/`; the host ships mock implementations so every page works without a backend. The backend developer re-implements the services (or writes their own routes against the fixed endpoint names) and reuses the templates and static files unchanged.

**Tech Stack:** Python 3.12+ (dev machine runs 3.14), Flask 3, Flask-Login, Flask-WTF, pytest; Jinja2; HTMX 2; Alpine.js 3; Tailwind CSS 3.4 (CLI, no bundler); Playwright and axe-core for the final checks.

**Spec:** `docs/superpowers/specs/2026-12-12-frontend-design.md` (referred to below as "the spec"; section numbers are its own). Visual reference: `design/demo-a-warm.html`. Executors read both.

## Global Constraints

- Server-rendered Jinja2 in Flask 3; HTMX and Alpine.js only for interactivity; Tailwind CSS for styling; no bundler. HTMX and Alpine are vendored into `static/js/vendor/`, never loaded from a CDN. Fonts (Bricolage Grotesque headings, DM Sans body) are self-hosted woff2, latin subset. No third-party scripts, fonts or analytics.
- Python code must run on 3.12 and later. Dev commands use the venv at `frontend/.venv` (`py -3.14 -m venv .venv`; run tools as `.venv/Scripts/python -m ...`).
- Budgets per page: under 100 KB JavaScript and 40 KB CSS compressed; LCP under 2.5 s on throttled 4G. `scripts/check_budgets.py` enforces the size part.
- WCAG 2.1 AA, visible focus, keyboard use of menus and modals, touch targets at least 44 by 44 px, honour `prefers-reduced-motion`.
- Colour tokens: ink `#1d1a16`, background `#fffdf9`, sand `#f7f1e8`, line `#e9e2d8`, accent `#e4581b`, accent dark `#c4460f`, teal `#0f5b5c`, success `#1f7a4d`. Card radius 20, button radius 12.
- Session cookie HttpOnly, SameSite=Lax, Secure when `MOCK` is off. CSRF token on every form (`{{ csrf_token() }}`) and sent by HTMX as `X-CSRFToken` via `hx-headers` on `<body>`. Logout is POST. `next` is honoured only for relative paths on this site.
- One role per account. Roles: `engineer`, `employer`, `admin`, `partner`. Employer sub-roles: `owner`, `recruiter`, `viewer`. Admin permissions: `verify`, `moderate`, `users`, `content`, `audit`.
- Payments, billing, checkout, invoices and the payment gateway are out of scope. The only billing code is `billing.pricing` and a stub `billing.checkout` (`/billing/checkout/<plan>`) that shows "payments are handled by the billing service".
- Engineers cannot start message threads. Hidden profile fields are absent from the page, not blank.
- Copy and look: plain language. No gradient-filled text, no two-tone headlines, no "New" announcement pills, no glow or dot-grid backgrounds, no invented statistics in production templates (mock numbers come from fixtures). Mock data uses fictional employers only.
- Every page template and partial begins with a header comment declaring its context, for example `{# context: job: JobDetail, form: FormState #}`.
- Money is `{amount, currency}` shown by the `money` filter (KES default). Times are UTC and shown in Africa/Nairobi by `date` and `timeago`. Documents are shown through `signed_url`, never public URLs.
- Commit built artefacts (`static/css/app.css`, `static/js/vendor/*`, `static/fonts/*`) so the backend developer does not need Node.
- Work on branch `frontend-build`. Commit after every task.

## Review Focus

1. **Open redirect via `next`.** `//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:alert(1)` and empty must all fall back to the role dashboard. (Task 4; used by Task 7.)
2. **Hostile query strings on job search.** `page=0`, `page=-3`, `page=abc`, `page=999999`, `salary_min=abc`, a 600-character `q`, `q=%00`, emoji and repeated params must render a normal page or empty state, never a 500. (Task 5.)
3. **Expired session during an HTMX action.** The response must be 401 with `HX-Redirect: /login?next=...`, not a login page injected into a fragment. (Task 4.)
4. **User text rendered unescaped.** Job titles, cover letters, messages, notes and profile fields containing `<script>` must appear escaped. `|safe` is allowed only on `description_html`. (Tasks 5, 8, 11, 14.)
5. **Reaching someone else's record.** An engineer opening another engineer's application or thread, an employer opening another company's job or applicant, and anyone opening a hidden profile must get 404, not 403 and not the data. (Tasks 6, 9, 11, 13, 14.)

---

## File Structure

```
frontend/
  package.json  tailwind.config.js  requirements.txt  .gitignore
  contracts/    models.py  services.py
  app/
    __init__.py (create_app)  config.py  extensions.py  filters.py  context.py  guards.py  emails.py
    services/__init__.py (get_services)   services/mock/ (one module per domain + fixtures/)
    blueprints/  site home auth jobs employers profiles messaging billing notifications admin dev
    templates/   layouts/ components/ partials/ <blueprint>/ emails/
    static/      src/app.css  css/  js/ (app.js upload.js vendor/)  fonts/  img/sprite.svg  sw.js  manifest.webmanifest
  scripts/      vendor.mjs  check_budgets.py  gen_docs.py
  tests/        conftest.py  manifest.py  test_*.py
  tests_e2e/    Playwright specs (Task 18)
  docs/         generated and written documentation (Task 19)
```

Each blueprint package holds `routes.py` and `forms.py` only. Each service has one Protocol in `contracts/services.py` and one mock module in `app/services/mock/`. Feature tasks add the model fields, Protocol methods and mock behaviour for their own domain.

## Task conventions

- Route tests use the Flask test client (`client` and `login_as(role)` fixtures from Task 4).
- Every route a task adds is also appended to `tests/manifest.py` as `Case(endpoint, params, role, expected_status)`. `test_routes_smoke.py` (Task 4) fails if any endpoint in `app.url_map` is missing from the manifest or on its `EXEMPT` list.
- "Verify in browser" steps mean: start the app (`.venv/Scripts/python -m flask --app app run --debug`), open the named pages in the Browser pane at 390 px and 1280 px wide, and confirm there is no layout break, no horizontal scroll, and the named states are reachable from `/_dev`.

---

### Task 1: Scaffold, asset pipeline, app factory

**Files:**
- Create: `frontend/package.json`, `frontend/tailwind.config.js`, `frontend/requirements.txt`, `frontend/.gitignore`, `frontend/app/{__init__,config,extensions}.py`, `frontend/app/static/src/app.css`, `frontend/app/templates/layouts/base.html`, `frontend/scripts/{vendor.mjs,check_budgets.py}`, `frontend/tests/{conftest.py,test_app.py}`
- Also add the existing `design/` folder to git (visual reference).

**Interfaces:**
- Produces: `create_app(config: dict | None = None) -> Flask`; `Config` keys `SECRET_KEY`, `SERVICES` (`"mock"` default), `MOCK` (True default), `WTF_CSRF_ENABLED`, `SESSION_COOKIE_HTTPONLY/SAMESITE/SECURE`; npm scripts `build:css`, `dev:css`, `vendor`; pytest fixtures `app`, `client`.

- [ ] **Step 1: Write failing tests in `tests/test_app.py`:** `test_root_serves_base_layout` (GET `/` is 200, body contains `<html lang="en">` and `/static/css/app.css`); `test_session_cookie_flags` (config HttpOnly True, SameSite `"Lax"`, Secure True when `MOCK` False); `test_vendored_assets_exist` (htmx, alpine and both font woff2 files exist under `app/static`); `test_budgets_script_passes` (runs `scripts/check_budgets.py`, exit code 0).
- [ ] **Step 2: Run `.venv/Scripts/python -m pytest tests/test_app.py -v`; expect failures.**
- [ ] **Step 3: Create the venv and install requirements (Flask>=3.0, Flask-Login, Flask-WTF, pytest); `npm install` Tailwind 3.4, htmx.org 2, alpinejs 3, `@fontsource-variable/bricolage-grotesque`, `@fontsource-variable/dm-sans`.** `vendor.mjs` copies the minified htmx and alpine and the latin woff2 files into `static/`. `tailwind.config.js` holds the colour tokens above, the two font families, radius and shadow tokens, and scans `app/templates/**/*.html`. `app.css` declares the `@font-face` rules and Tailwind layers.
- [ ] **Step 4: Implement `create_app` and a minimal `base.html` (skip link, `hx-headers` CSRF on body, `{% block content %}`), and `check_budgets.py` (gzip-measures `static/css/app.css` against 40 KB and the summed `static/js/**/*.js` against 100 KB).** Run `npm run vendor && npm run build:css`.
- [ ] **Step 5: Run the tests; expect pass. Commit** `chore: scaffold frontend host app and asset pipeline`.

---

### Task 2: Contracts core and the services container

**Files:**
- Create: `frontend/contracts/{__init__,models,services}.py`, `frontend/app/services/__init__.py`, `frontend/app/services/mock/__init__.py`, `frontend/tests/test_contracts.py`

**Interfaces:**
- Produces in `contracts.models`: `Money(amount: int, currency: str = "KES")`; `Page[T]` dataclass (`items, page, per_page, total`) with properties `pages` (at least 1) and `has_prev`, `has_next`; `FormState(values: dict, errors: dict[str, list[str]], form_errors: list[str])` with `.error(field) -> str | None` and `.ok`; `Role` literal type; `CurrentUser` (fields in spec section 5.3).
- Produces in `contracts.services`: empty Protocols `AuthService, JobService, ApplicationService, ProfileService, EmployerService, MessagingService, NotificationService, UploadService, PlanService, AdminService` (later tasks add methods) and `Services` dataclass with one field per protocol (`auth, jobs, applications, profiles, employers, messaging, notifications, uploads, plans, admin`).
- Produces in `app.services`: `init_services(app: Flask) -> None` and `get_services() -> Services` (reads `current_app.extensions["services"]`). `SERVICES="mock"` calls `mock.build_mock_services()`; `SERVICES="real"` with nothing registered raises `RuntimeError("real services not configured")`.

- [ ] **Step 1: Write failing tests:** `test_page_pages_math` (total 45, per_page 20 gives pages 3; total 0 gives pages 1; page 2 of 3 has both `has_prev` and `has_next`); `test_formstate_error_returns_first_message_or_none`; `test_real_services_without_registration_raises`; `test_get_services_returns_container_with_all_ten_services`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass. Step 5: commit** `feat: contracts core and service container`.

---

### Task 3: Design system, layouts, components, filters, styleguide

**Files:**
- Create: `frontend/app/filters.py`, `frontend/app/templates/layouts/{public,auth,app,adm}.html`, `frontend/app/templates/components/{ui,forms,cards,seo}.html`, `frontend/app/static/img/sprite.svg`, `frontend/app/static/js/app.js`, `frontend/app/blueprints/dev/{__init__,routes}.py` (styleguide only for now), `frontend/app/templates/dev/styleguide.html`, `frontend/tests/{test_filters,test_styleguide,test_template_contract}.py`
- Modify: `frontend/app/static/src/app.css`, `frontend/app/__init__.py`

**Interfaces:**
- Produces filters (registered by `register_filters(app)`): `money(value: Money, compact: bool = False) -> str` (`Money(280000)` gives `"KES 280,000"`, compact gives `"KES 280k"`); `date(dt, fmt: str = "%d %b %Y") -> str` in Africa/Nairobi; `timeago(dt, now=None) -> str` (`"just now"`, `"4h ago"`, `"2 days ago"`, `"3 weeks ago"`); `initials(name: str) -> str` (`"Wanjiru Kamau"` gives `"WK"`).
- Produces macros: `ui.html`: `button(label, href=None, variant="primary", type="button", **attrs)`, `badge`, `verified_badge(company)`, `status_pill(status)`, `avatar(name, url=None, size=36)`, `empty_state(title, text, action=None)`, `tabs`, `modal`, `flash_messages()`, `icon(name)`; `forms.html`: `field`, `select`, `checkbox`, `file_upload(kind, name)`, `stepper(steps, current)`; `cards.html`: `job_card(job)`, `company_card`, `engineer_card`, `pagination(page, endpoint, **args)`; `seo.html`: `jobposting_jsonld(job)`.
- Layout blocks: `title`, `description`, `robots`, `canonical`, `og`, `content`, `scripts`. `public.html` has the sticky header and footer from Demo A and a bottom tab bar under 720 px; `app.html` has the sidebar shell (spec section 7); `auth.html` a centred card on sand; `adm.html` the dense shell with a role strip.
- `app.js` configures htmx so 422 responses swap, and on `htmx:responseError` with status 401 follows `HX-Redirect`.

- [ ] **Step 1: Write failing tests:** filter tests with the exact examples above, plus `timeago` boundaries; `test_styleguide_renders_every_macro` (GET `/styleguide` is 200 with the MOCK config and each macro name as a heading; 404 when `MOCK` is False); `test_page_templates_declare_context` (every file in `templates/` outside `layouts/`, `components/` and `emails/` has a first-line `{# context: ... #}` header).
- [ ] **Step 2: Run; expect failures.**
- [ ] **Step 3: Implement the layouts, macros and filters, porting the look from `design/demo-a-warm.html` (hero search pill, card with blueprint-grid tile and company initial, chips, sticky apply card). No gradient text, no announcement pill.** Rebuild CSS.
- [ ] **Step 4: Run the tests; expect pass.**
- [ ] **Step 5: Verify in browser: `/styleguide` at 390 and 1280 px, every component in every state, focus rings visible when tabbing.**
- [ ] **Step 6: Commit** `feat: design system, layouts, components and filters`.

---

### Task 4: Demo accounts, auth core, guards, dev toolbar, smoke harness

**Files:**
- Create: `frontend/app/context.py`, `frontend/app/guards.py`, `frontend/app/services/mock/{auth.py,scenarios.py}`, `frontend/app/services/mock/fixtures/users.py`, `frontend/app/blueprints/dev/toolbar.py`, `frontend/app/templates/dev/index.html`, `frontend/tests/{manifest.py,test_routes_smoke.py,test_guards.py}`
- Modify: `frontend/tests/conftest.py`, `frontend/contracts/{models,services}.py`

**Interfaces:**
- Produces: `AuthService.authenticate(identifier: str, password: str) -> AuthResult` (`status` one of `ok | needs_2fa | invalid | rate_limited`, `user_id`), `AuthService.get_user(user_id: str) -> CurrentUser | None`; fixtures `DEMO_ACCOUNTS` (engineer, employer owner, employer viewer, admin with all permissions) and `DEMO_PASSWORD`; a Flask-Login user loader backed by `get_user`.
- Guards in `app.guards`: `login_required`, `role_required(*roles)`, `company_role_required(*roles)`, `verified_email_required`, `admin_permission(name: str)`; `safe_next(target: str | None, default: str) -> str`.
- Anonymous failing a guard redirects to `/login?next=<path>` (or, when the request has `HX-Request`, returns 401 with `HX-Redirect` to that URL); a signed-in user with the wrong role gets the 403 page.
- `scenarios.flags() -> frozenset[str]`, values `email_unverified, phone_unverified, profile_low, twofa, rate_limited, expired_job, empty_lists, server_error`, stored in a `dev_scenario` cookie. Context processor exposes `current_user`, `scenario_flags`, `SITE_NAME`.
- Dev endpoints (registered only when `MOCK`): `dev.index` GET `/_dev`, `dev.switch` POST, `dev.scenario` POST, `dev.reset` POST (restores fixtures).
- Test fixtures: `login_as(role: str)` signs in the matching demo account on the test client. `tests/manifest.py` defines `Case(endpoint, params, role, status)`, `MANIFEST: list[Case]`, `EXEMPT: set[str]`.

- [ ] **Step 1: Write failing tests:** `test_safe_next_rejects_external` (the five bad inputs in Review Focus 1 return the default; `/jobs?q=a` is kept); `test_anonymous_redirected_to_login_with_next`; `test_wrong_role_gets_403_page`; `test_htmx_unauthenticated_returns_401_with_hx_redirect`; `test_dev_switch_sets_current_user_role`; `test_scenario_cookie_sets_flags`; `test_every_endpoint_is_in_manifest_or_exempt`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: `/_dev` switches between the four demo accounts and the header reflects each.**
- [ ] **Step 6: Commit** `feat: demo accounts, guards, dev toolbar and route smoke harness`.

---

### Task 5: Jobs mock data and the core public pages (P01, P02, P03, P05, P06)

**Files:**
- Create: `frontend/app/services/mock/{jobs.py,fixtures/{companies,jobs}.py}`, `frontend/app/blueprints/{home,jobs}/{__init__,routes}.py`, `frontend/app/templates/{home/index,jobs/list,jobs/detail,jobs/gone}.html`, `frontend/app/templates/partials/{job_results,save_button}.html`, `frontend/tests/test_jobs_public.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Produces models: `CompanyRef(name, slug, logo, verified)`, `JobSummary`, `JobDetail`, `JobFilters` (fields in spec 5.4) with `JobFilters.from_args(args: Mapping[str, str]) -> JobFilters` that never raises (bad values fall back to defaults; `q` truncated to 100 characters; `page` clamped to at least 1).
- Produces `JobService.search(filters: JobFilters, viewer_id: str | None) -> Page[JobSummary]`, `.get(slug: str, viewer_id: str | None) -> JobDetail | None`, `.latest(n: int) -> list[JobSummary]`, `.city_counts() -> list[tuple[str, int]]`, `.discipline_roles() -> dict[str, list[str]]`, `.toggle_saved(user_id: str, job_id: str) -> bool`.
- Endpoints: `home.index`, `jobs.list`, `jobs.detail(slug)`, `jobs.by_discipline(slug)`, `jobs.by_location(slug)`, `jobs.save(job_id)` POST.
- Fixtures: at least 24 jobs across 8 fictional employers, 4 disciplines, 5 cities plus remote, one expired job, one employer with `verified=False`.

- [ ] **Step 1: Write failing tests:** `test_list_filters_by_discipline` (`?discipline=civil` returns only Civil titles); `test_htmx_request_returns_fragment_only` (with `HX-Request` the body has no `<html`); `test_hostile_query_params_never_500` (every Review Focus 2 input returns 200); `test_detail_has_jobposting_jsonld` (contains `"@type": "JobPosting"` and the title); `test_expired_job_returns_410_with_similar_jobs`; `test_unverified_employer_shows_pending_not_badge`; `test_title_with_script_tag_is_escaped`; `test_save_requires_login` (anonymous: redirect, or 401 plus `HX-Redirect` for HTMX) and `test_save_toggles_and_returns_button_partial`; `test_detail_has_canonical_and_report_link`; `test_home_has_no_hardcoded_stats` (home page numbers all come from fixtures: patching `city_counts` changes the page).
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: home, `/jobs` with filters and the mobile filter sheet, a detail page, the expired variant (scenario `expired_job`).**
- [ ] **Step 6: Commit** `feat: public home, job listing and job detail pages`.

---

### Task 6: Companies, public profiles, pricing, static pages, errors (P07 to P12)

**Files:**
- Create: `frontend/app/services/mock/{plans.py,fixtures/{profiles,plans}.py}`, `frontend/app/blueprints/{employers,profiles,billing,site}/{__init__,routes,forms}.py` (public parts only), `frontend/app/templates/{employers/{directory,public},profiles/public,billing/{pricing,checkout_stub},site/{about,contact,terms,privacy,help},errors/{403,404,410,429,500,maintenance}}.html`, `frontend/tests/test_public_misc.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/app/__init__.py` (error handlers), `frontend/tests/manifest.py`

**Interfaces:**
- Produces: `Company`, `EngineerProfile` (with `visibility` in `public | employers | hidden` and per-field flags `show_email, show_phone, show_salary, show_current_employer`), `Plan(code, name, price: Money, period, features: list[str], capabilities: list[str])`; `EmployerService.directory(q: str, page: int) -> Page[Company]`, `.get_public(slug: str) -> Company | None`; `ProfileService.get_public(handle: str, viewer: CurrentUser | None) -> EngineerProfile | None` (returns an already-filtered profile, or `None` when the viewer may not see it); `PlanService.plans() -> list[Plan]`.
- Endpoints: `employers.directory`, `employers.public(slug)`, `profiles.public(handle)`, `billing.pricing`, `billing.checkout(plan)` (stub), `site.about|contact|terms|privacy|help`. Plans table as spec 5.7.

- [ ] **Step 1: Write failing tests:** `test_hidden_profile_is_404_for_everyone_but_owner`; `test_employers_visibility_profile_404_for_anonymous_200_for_verified_employer`; `test_hidden_fields_absent_not_blank` (email string not in HTML when `show_email` is False); `test_pricing_buttons_link_to_billing_checkout`; `test_checkout_stub_renders_notice`; `test_contact_form_422_with_errors_then_success_message`; `test_error_pages_use_site_layout_and_link_home` (403, 404, 410, 429, 500, maintenance); `test_server_error_scenario_renders_500_page`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: employer directory and company page, a public profile in each visibility state, pricing, contact, each error page.**
- [ ] **Step 6: Commit** `feat: companies, public profiles, pricing, static and error pages`.

---

### Task 7: Authentication screens (A01 to A11)

**Files:**
- Create: `frontend/app/blueprints/auth/{__init__,routes,forms}.py`, `frontend/app/templates/auth/{login,two_factor,register,register_engineer,register_employer,complete,verify_email_pending,verify_email_result,verify_phone,forgot,reset}.html`, `frontend/tests/test_auth_flows.py`
- Modify: `frontend/app/services/mock/auth.py`, `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds to `AuthService`: `register_engineer(values: dict) -> RegisterResult`, `register_employer(values: dict) -> RegisterResult` (both return a `FormState` on validation failure), `verify_totp(user_id: str, code: str) -> bool`, `verify_email(token: str) -> str` (`ok | expired | invalid`), `send_phone_otp(user_id: str) -> None`, `verify_phone(user_id: str, code: str) -> bool`, `request_password_reset(identifier: str) -> None`, `reset_password(token: str, new_password: str) -> bool`, `complete_social_signup(user_id: str, role: str) -> None`.
- Endpoints per spec 6 group A, named `auth.login`, `auth.two_factor`, `auth.register`, `auth.register_engineer`, `auth.register_employer`, `auth.complete`, `auth.verify_email_pending`, `auth.verify_email(token)`, `auth.verify_phone`, `auth.forgot`, `auth.reset(token)`, `auth.logout` (POST), plus mock-only `auth.oauth_start(provider)` that simulates a provider round trip. Forms in `auth/forms.py` (Flask-WTF): `LoginForm`, `RegisterEngineerForm`, `RegisterEmployerForm`, `ForgotForm`, `ResetForm`, `OtpForm`. Password minimum 8 characters.
- Post-login target: `safe_next(request.args.get("next"), role_dashboard_url)`; dashboards are `engineer.dashboard` (`/me`) and `employers.dashboard` (`/employer`) and `admin.dashboard` (`/admin`); until those tasks land, redirect to `/`.

- [ ] **Step 1: Write failing tests:** `test_login_redirects_to_safe_next_or_dashboard`; `test_wrong_password_shows_generic_message_only` (text `Incorrect email or password`, no per-field error); `test_twofa_scenario_requires_code_before_session` (after password the user is not authenticated until `/login/2fa` succeeds); `test_rate_limited_scenario_returns_429_with_wait_time`; `test_register_duplicate_email_error`; `test_register_short_password_error`; `test_verify_email_ok_expired_invalid_states`; `test_otp_page_has_cooldown_attribute` (`data-cooldown="60"`); `test_logout_get_is_405_post_redirects_home`; `test_signed_in_user_visiting_login_is_redirected`; `test_post_without_csrf_token_is_400` (with `WTF_CSRF_ENABLED` True in the test config); `test_oauth_new_user_lands_on_complete`.
- [ ] **Step 2: Run; expect failures. Step 3: implement (60-second resend countdown and show-password toggle in Alpine). Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: walk register as engineer and as employer, login, 2FA, forgot and reset, at 390 px.**
- [ ] **Step 6: Commit** `feat: authentication screens and flows`.

---

### Task 8: Uploads, profile builder, apply flow (P04, E02, E03)

**Files:**
- Create: `frontend/app/services/mock/{uploads.py,profiles.py,applications.py}`, `frontend/app/blueprints/{profiles,jobs}/…` (own-profile and apply routes), `frontend/app/templates/{profiles/overview,profiles/step,jobs/apply,jobs/applied}.html`, `frontend/app/templates/partials/{profile_step,upload_field}.html`, `frontend/app/static/js/upload.js`, `frontend/tests/{test_uploads,test_profile_builder,test_apply}.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Produces: `UploadService.sign(user_id: str, kind: str, filename: str, size: int, content_type: str) -> SignedUpload | UploadError` (kinds: `cv, certificate, logo, avatar, portfolio, attachment, company_doc`; types pdf, png, jpg, webp; max 10 MB), `SignedUpload(url, fields, key)`; mock `PUT /_mock/upload/<key>`; `POST /uploads/sign` as `uploads.sign`.
- `ProfileService.get_own(user_id) -> EngineerProfile`, `.save_step(user_id, step: str, values: dict) -> FormState | EngineerProfile` (steps `basics, experience, education, skills, certifications, portfolio, preferences`), `.completeness(profile) -> Completeness(percent, missing: list[tuple[str, str]])`.
- `ApplicationService.apply(user_id, slug, cv_key: str | None, cover_letter: str, answers: dict) -> Application | FormState`, `.my_applications(user_id, status: str | None, page: int) -> Page[Application]`.
- Endpoints: `profiles.overview` `/me/profile`, `profiles.edit_step(step)` `/me/profile/<step>`, `jobs.apply(slug)`; apply gate: signed in, email verified, completeness at least 60.

- [ ] **Step 1: Write failing tests:** `test_sign_rejects_exe_and_oversize` (service returns `UploadError`; endpoint returns 422 and the page shows an inline message and sets no hidden key); `test_apply_anonymous_redirects_to_login_with_next`; `test_apply_blocked_when_email_unverified` (scenario; message shown, no form); `test_apply_blocked_when_profile_low_lists_missing_with_links` (links to `/me/profile/<step>`); `test_successful_apply_appears_in_my_applications`; `test_cover_letter_with_script_is_escaped`; `test_step_save_returns_partial_with_saved_marker_and_new_percent`; `test_unknown_step_is_404`; `test_registration_number_required_when_body_chosen`.
- [ ] **Step 2: Run; expect failures. Step 3: implement; `upload.js` checks type and size, requests the signed upload, PUTs the file, writes the key to a hidden input, shows progress, disables submit while uploading. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: profile builder on a phone (steps, autosave tick, upload progress and error), apply from a job detail page through to confirmation.**
- [ ] **Step 6: Commit** `feat: uploads, profile builder and apply flow`.

---

### Task 9: Engineer dashboard, applications, saved jobs, alerts (E01, E04 to E07)

**Files:**
- Create: `frontend/app/blueprints/engineer/{__init__,routes}.py` (dashboard), extend `jobs` blueprint for `my_applications`, `my_application`, `saved`, `alerts`; templates `engineer/dashboard.html`, `jobs/{my_applications,my_application,saved,alerts}.html`, `partials/alert_row.html`; mock: extend `jobs.py`, `applications.py`; `frontend/tests/test_engineer_area.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds: `JobService.saved(user_id, page) -> Page[JobSummary]`, `.alerts(user_id) -> list[Alert]`, `.create_alert(user_id, filters: JobFilters, frequency: str) -> Alert`, `.toggle_alert(user_id, alert_id) -> Alert`, `.delete_alert(user_id, alert_id) -> None`; `ApplicationService.get(user_id, application_id) -> Application | None` (None when not owned), `.withdraw(user_id, application_id) -> Application`.
- Endpoints: `engineer.dashboard` `/me`, `jobs.my_applications`, `jobs.my_application(id)`, `jobs.saved`, `jobs.alerts`, `jobs.alert_create`, `jobs.alert_toggle(id)`, `jobs.alert_delete(id)`, `jobs.withdraw(id)`. Application statuses: `submitted, viewed, shortlisted, interview, rejected, hired, withdrawn`.

- [ ] **Step 1: Write failing tests:** `test_other_users_application_is_404`; `test_withdraw_sets_status_withdrawn_and_removes_withdraw_button`; `test_saved_list_and_expired_marker`; `test_alert_create_prefilled_from_search_filters`; `test_alert_toggle_returns_row_partial`; `test_alert_delete_other_users_is_404`; `test_dashboard_shows_completeness_matches_interviews_messages`; `test_empty_lists_scenario_shows_empty_states_with_actions`; `test_engineer_pages_403_for_employer_role`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: dashboard, applications filter and detail timeline, saved, alerts at both widths; app shell sidebar and bottom bar.**
- [ ] **Step 6: Commit** `feat: engineer dashboard, applications, saved jobs and alerts`.

---

### Task 10: Notifications and engineer settings (E11, E12)

**Files:**
- Create: `frontend/app/services/mock/notifications.py`, `frontend/app/blueprints/{notifications,profiles}/…` (settings routes), `frontend/app/templates/{notifications/center,profiles/settings}.html`, `frontend/app/templates/partials/{notification_list,badge,settings_tab}.html`, `frontend/tests/test_settings_notifications.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/app/services/mock/profiles.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds: `NotificationService.list(user_id, page) -> Page[Notification]`, `.mark_all_read(user_id) -> None`, `.unread_count(user_id) -> int`; `ProfileService.get_settings(user_id) -> Settings`, `.save_settings(user_id, tab: str, values: dict) -> FormState | Settings`, `.request_export(user_id) -> None`, `.request_delete(user_id, password: str) -> FormState | None`.
- Endpoints: `notifications.center` `/me/notifications`, `notifications.read` POST, `notifications.badge` GET `/notifications/badge`, `profiles.settings(tab)` `/me/settings/<tab>` with tabs `account, privacy, notifications, security, data`; `profiles.settings_save(tab)` POST. Privacy tab fields per spec 5.4.

- [ ] **Step 1: Write failing tests:** `test_unknown_settings_tab_is_404`; `test_privacy_save_hidden_makes_public_profile_404` (uses Task 6 route); `test_per_field_switches_default_off`; `test_export_request_shows_email_link_message`; `test_delete_requires_correct_password_then_shows_grace_banner`; `test_mark_all_read_zeroes_badge_count`; `test_badge_partial_polls_every_120s_when_visible` (`hx-trigger` contains `every 120s`); `test_security_tab_shows_2fa_setup_key_and_code_field`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: bell and badge in the shell, notification centre, every settings tab at 390 px.**
- [ ] **Step 6: Commit** `feat: notification centre and settings`.

---

### Task 11: Messaging and interviews (E08, E09, E10, M11)

**Files:**
- Create: `frontend/app/services/mock/{messaging.py,fixtures/threads.py}`, `frontend/app/blueprints/messaging/{__init__,routes,forms}.py`, `frontend/app/templates/messaging/{inbox,thread,interviews,new}.html`, `frontend/app/templates/partials/{message_bubble,thread_list,interview_row}.html`, `frontend/tests/test_messaging.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds: `MessagingService.threads(user: CurrentUser, q: str | None) -> list[Thread]`, `.get_thread(user, thread_id) -> Thread | None` (None when not a participant), `.send(user, thread_id, body: str) -> Message | FormState`, `.new_since(user, thread_id, after_id: str) -> list[Message]`, `.start(user, application_id_or_handle: str, body: str) -> Thread | FormState` (employers only), `.interviews(user) -> list[Interview]`, `.respond_interview(user, interview_id, action: str, proposed_at=None) -> Interview` (`accept | decline | propose`).
- Endpoints (the same view functions mounted under both prefixes): `messaging.inbox` `/me/messages` and `/employer/messages`, `messaging.thread(thread_id)`, `messaging.send(thread_id)` POST, `messaging.poll(thread_id)` GET `/<role>/messages/<id>/new?after=`, `messaging.start` POST `/employer/messages/new`, `messaging.interviews`, `messaging.interview_respond(id)` POST. Layout follows the signed-in role. Thread polling every 15 s while visible.

- [ ] **Step 1: Write failing tests:** `test_thread_of_another_user_is_404`; `test_engineer_cannot_start_thread` (403); `test_employer_can_start_thread_with_own_applicant`; `test_employer_cannot_start_thread_with_stranger_without_candidate_capability`; `test_message_body_with_script_is_escaped`; `test_send_returns_bubble_partial_and_poll_returns_only_newer`; `test_empty_body_rejected_with_422`; `test_interview_accept_updates_status_and_row_partial`; `test_inbox_layout_matches_role` (engineer shell vs employer shell).
- [ ] **Step 2: Run; expect failures. Step 3: implement (phone: list and conversation as separate screens). Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: inbox and thread at 390 and 1280 px for both roles, interview accept, new message via poll.**
- [ ] **Step 6: Commit** `feat: messaging and interviews`.

---

### Task 12: Employer dashboard, setup, company, team, settings (M01 to M04, M16)

**Files:**
- Create: `frontend/app/services/mock/employers.py` (extend), `frontend/app/blueprints/employers/…` (area routes), `frontend/app/templates/employers/{dashboard,setup,company_edit,team,settings}.html`, `frontend/app/templates/partials/{verification_checklist,team_row}.html`, `frontend/tests/test_employer_area.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds: `EmployerService.dashboard(company_id) -> EmployerDashboard`, `.get_company(company_id) -> Company`, `.verification(company_id) -> VerificationStatus` (`status` one of `unverified | pending | verified | rejected`, `reason`, `checklist: list[tuple[str, bool]]`), `.save_company(company_id, values: dict) -> FormState | Company`, `.team(company_id) -> list[TeamMember]`, `.invite(company_id, email: str, role: str) -> FormState | TeamMember`, `.remove_member(company_id, member_id) -> None`.
- Endpoints: `employers.dashboard` `/employer`, `employers.setup`, `employers.company_edit`, `employers.team`, `employers.invite` POST, `employers.remove_member(id)` POST, `employers.settings(tab)`.

- [ ] **Step 1: Write failing tests:** `test_engineer_gets_403_on_employer_pages`; `test_viewer_cannot_invite_or_see_invite_button` (403 and button absent); `test_verification_states_render` (all four, rejected shows the reason); `test_company_edit_validation_errors_422`; `test_invite_adds_pending_member_and_remove_deletes`; `test_logo_field_uses_upload_kind_logo`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: employer dashboard, setup checklist in each state, team, as owner and as viewer.**
- [ ] **Step 6: Commit** `feat: employer dashboard, setup, company and team`.

---

### Task 13: Employer jobs and the posting stepper (M05, M06)

**Files:**
- Create: `frontend/app/blueprints/employers/jobs_routes.py` (registered on `employers`), `frontend/app/templates/employers/{jobs,job_form,job_preview}.html`, `frontend/app/templates/partials/{job_row,job_form_step}.html`, `frontend/tests/test_employer_jobs.py`
- Modify: `frontend/app/services/mock/jobs.py`, `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds: `JobService.employer_jobs(company_id, status: str | None, page: int) -> Page[JobSummary]`, `.get_for_edit(company_id, job_id) -> JobDetail | None` (None when not owned), `.save_draft(company_id, job_id: str | None, step: str, values: dict) -> FormState | JobDetail`, `.submit(company_id, job_id) -> JobDetail` (becomes `pending_review` unless the company is verified, then `live`), `.close(company_id, job_id)`, `.renew(...)`, `.duplicate(...)`.
- Endpoints: `employers.jobs` `/employer/jobs`, `jobs.post_new` `/employer/jobs/new`, `jobs.post_edit(job_id)`, `jobs.post_step(job_id, step)` POST, `jobs.post_submit(job_id)` POST, `employers.job_close|renew|duplicate(job_id)` POST. Steps: `details, requirements, pay, preview`. States: `draft, pending_review, live, expired, closed, rejected`.

- [ ] **Step 1: Write failing tests:** `test_unverified_company_submit_goes_to_pending_review_verified_goes_live`; `test_each_step_validates_required_fields`; `test_draft_autosave_returns_partial_and_keeps_values`; `test_preview_step_renders_the_public_job_card`; `test_status_tabs_show_counts`; `test_close_renew_duplicate_change_state`; `test_editing_another_companys_job_is_404`; `test_viewer_cannot_post_or_submit`; `test_job_title_with_script_is_escaped_in_employer_list`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: post a job end to end as an unverified and as a verified employer; status tabs; at 390 px.**
- [ ] **Step 6: Commit** `feat: employer job management and posting stepper`.

---

### Task 14: Applicant pipeline, application review, candidate search (M07 to M10)

**Files:**
- Create: `frontend/app/blueprints/employers/pipeline_routes.py`, `frontend/app/templates/employers/{pipeline,application,candidates,candidate}.html`, `frontend/app/templates/partials/{pipeline_card,note_list,candidate_row,upsell}.html`, `frontend/tests/test_pipeline_candidates.py`
- Modify: `frontend/app/services/mock/{applications,employers}.py`, `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds: `ApplicationService.pipeline(company_id, job_id) -> dict[str, list[Application]]` (keys are stages `submitted, viewed, shortlisted, interview, rejected, hired`), `.get_for_employer(company_id, application_id) -> Application | None`, `.set_stage(company_id, application_id, stage: str) -> Application | FormState`, `.add_note(company_id, application_id, body: str) -> list[Note]`; `EmployerService.search_candidates(company_id, filters: dict, page: int) -> Page[EngineerProfile] | None` (None when the plan lacks `can_search_candidates`), `.get_candidate(company_id, handle) -> EngineerProfile | None`.
- Endpoints: `employers.pipeline(job_id)`, `employers.application(application_id)`, `employers.stage(application_id)` POST, `employers.note(application_id)` POST, `employers.candidates`, `employers.candidate(handle)`. The upsell state links to `billing.checkout`. Board and table views switch with `?view=board|table`; stage change is a select menu, drag is an optional enhancement.

- [ ] **Step 1: Write failing tests:** `test_pipeline_groups_applicants_by_stage`; `test_stage_change_returns_card_partial_and_updates`; `test_invalid_stage_is_422`; `test_note_with_script_is_escaped`; `test_other_companys_application_is_404`; `test_viewer_cannot_change_stage`; `test_candidates_without_capability_show_upsell_linking_to_checkout`; `test_candidates_with_capability_exclude_hidden_profiles`; `test_candidate_page_respects_visibility_flags`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: board and table, stage change, application review with CV viewer, candidate search in both plan states.**
- [ ] **Step 6: Commit** `feat: applicant pipeline, application review and candidate search`.

---

### Task 15: Admin (D01 to D10)

**Files:**
- Create: `frontend/app/services/mock/{admin.py,fixtures/admin.py}`, `frontend/app/blueprints/admin/{__init__,routes}.py`, `frontend/app/templates/admin/{dashboard,verification_queue,verification_review,moderation_queue,moderation_review,users,user,audit_log,content,content_edit}.html`, `frontend/app/templates/partials/queue_row.html`, `frontend/tests/test_admin.py`
- Modify: `frontend/contracts/{models,services}.py`, `frontend/tests/manifest.py`

**Interfaces:**
- Adds `AdminService`: `dashboard() -> AdminDashboard` (figures labelled sample data), `.queue(kind: str, page: int) -> Page[QueueItem]` (`verification | moderation`), `.decide(actor_id, kind, item_id, decision: str, reason: str | None) -> QueueItem | FormState`, `.users(q, page) -> Page[UserRow]`, `.set_user_status(actor_id, user_id, status: str)`, `.audit(filters, page) -> Page[AuditEntry]`, `.content_pages() -> list[ContentPage]`, `.save_content(actor_id, slug, body) -> FormState | ContentPage`. Every mutating call appends an `AuditEntry`.
- Endpoints named in spec group D (`admin.dashboard`, `admin.verification_queue`, `admin.verification_review(id)`, `admin.moderation_queue`, `admin.moderation_review(id)`, `admin.decision(kind, id)` POST, `admin.users`, `admin.user(id)`, `admin.user_status(id)` POST, `admin.audit_log`, `admin.content`, `admin.content_edit(slug)`). Permissions per spec 5.3.

- [ ] **Step 1: Write failing tests:** `test_permission_mapping_blocks_missing_permission` (account without `verify` gets 403 on D02 and D03, `moderate` on D04 and D05, and so on); `test_dashboard_requires_any_permission`; `test_reject_requires_reason`; `test_decision_writes_audit_entry`; `test_user_suspend_and_restore`; `test_content_edit_saves_and_site_page_reflects_it`; `test_admin_pages_403_for_other_roles`; `test_dashboard_figures_marked_sample_data`.
- [ ] **Step 2: Run; expect failures. Step 3: implement (analytics as inline SVG, no chart library). Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: each admin page at 1280 px, queue action on a phone-width window.**
- [ ] **Step 6: Commit** `feat: admin area`.

---

### Task 16: Email templates (9)

**Files:**
- Create: `frontend/app/emails.py`, `frontend/app/templates/emails/base.html`, `frontend/app/templates/emails/{welcome,verify_email,reset_password,application_received,application_status,job_alert_digest,interview_invitation,employer_decision,job_expiring}.{html,txt}`, `frontend/tests/test_emails.py`
- Modify: `frontend/app/blueprints/dev/toolbar.py` (preview route)

**Interfaces:**
- Produces `emails.render(name: str, **ctx) -> RenderedEmail(subject: str, html: str, text: str)`; dev route `dev.email_preview(name)` `/_dev/emails/<name>`. Email HTML uses inline styles only and the Demo A colours.

- [ ] **Step 1: Write failing tests:** `test_every_email_renders_subject_html_and_text`; `test_user_supplied_name_is_escaped_in_html` (`<b>` in a name); `test_digest_has_unsubscribe_link`; `test_html_has_no_link_or_script_tags`; `test_unknown_email_name_raises`.
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: preview each email at 390 and 600 px.**
- [ ] **Step 6: Commit** `feat: transactional email templates`.

---

### Task 17: Offline support and performance budgets

**Files:**
- Create: `frontend/app/static/{sw.js,manifest.webmanifest}`, `frontend/app/templates/site/offline.html`, `frontend/tests/test_pwa.py`
- Modify: `frontend/app/templates/layouts/base.html`, `frontend/app/static/js/app.js`, `frontend/app/blueprints/site/routes.py` (serve `/sw.js` from the root scope, `/offline`)

**Interfaces:**
- `sw.js` caches static assets and public job pages already viewed, serves `/offline` when a navigation fails, never handles non-GET requests or HTMX fragments, never caches paths starting `/me`, `/employer`, `/admin`, `/billing`, `/login`, `/register`, `/verify`, `/oauth`, `/_dev`, and clears its page cache when told. Logout redirects to `/?signed_out=1`; `app.js` sees the parameter and posts `{type: "clear"}` to the worker.

- [ ] **Step 1: Write failing tests:** `test_manifest_is_valid_json_with_name_icons_start_url_display`; `test_sw_source_lists_every_denied_prefix`; `test_sw_served_from_root_with_javascript_type`; `test_offline_page_renders`; `test_base_layout_registers_worker`; `test_budgets_script_passes_with_all_pages_assets` (extend `check_budgets.py` to measure every built asset).
- [ ] **Step 2: Run; expect failures. Step 3: implement. Step 4: run; expect pass.**
- [ ] **Step 5: Verify in browser: install prompt data present, go offline in the pane and confirm a viewed job page loads and `/me` does not come from cache; after logout the page cache is empty.**
- [ ] **Step 6: Commit** `feat: offline support and budget checks`.

---

### Task 18: End-to-end flows and accessibility sweep

**Files:**
- Create: `frontend/tests_e2e/{playwright.config.mjs,flows.spec.mjs,a11y.spec.mjs}`; add dev dependencies `@playwright/test`, `@axe-core/playwright`

**Interfaces:**
- Consumes: the running mock host (`npm run e2e` starts it on a free port, runs Playwright with Chromium, stops it).

- [ ] **Step 1: Write the specs:** `flows.spec.mjs` covers register as engineer then verify then complete profile to 60 percent then apply to a job and see it in My applications; employer registers, completes setup, posts a job, sees it in pending review; engineer message round trip; admin approves a verification. `a11y.spec.mjs` loads every route in the manifest for its role at 390 and 1280 px and asserts no axe violations of impact serious or critical, no horizontal scroll, and every interactive element at least 44 px in its smaller dimension on the 390 px run.
- [ ] **Step 2: Install Playwright Chromium and run `npm run e2e`; expect failures where the sweep finds real issues.**
- [ ] **Step 3: Fix each finding in the templates or CSS (not by relaxing the checks); rerun until green.**
- [ ] **Step 4: Commit** `test: end-to-end flows and accessibility sweep`.

---

### Task 19: Generated documentation and handoff

**Files:**
- Create: `frontend/scripts/gen_docs.py`, `frontend/docs/{README,sitemap-and-pages,auth,integration-contract,route-map,design-system,handoff-checklist}.md`, `frontend/tests/test_docs_fresh.py`
- Modify: root `README.md` (link the frontend docs)

**Interfaces:**
- `python scripts/gen_docs.py [--check]` writes (or with `--check` verifies, exit 1 on drift) `docs/route-map.md` (from `app.url_map`: URL, methods, endpoint, arguments, guard) and `docs/integration-contract.md` (model fields from `contracts/models.py`, service method signatures and docstrings from `contracts/services.py`, per-template context headers collected from `templates/`, partial map, form field names from the `forms.py` files). The other five documents are written by hand from spec sections 5, 6, 8 and 10.
- `handoff-checklist.md` lists, in recommended order, the services the backend developer implements, the endpoint names they must register, the filters extension, session and CSRF settings, the upload signing and payments hand-off (`billing.checkout`), and a definition of done per service (the matching smoke-manifest cases pass against their implementation).

- [ ] **Step 1: Write failing tests:** `test_route_map_is_fresh` (runs `gen_docs.py --check`); `test_contract_doc_mentions_every_service_method`; `test_every_page_template_appears_in_contract_doc`.
- [ ] **Step 2: Run; expect failures. Step 3: implement the generator and write the five hand-written documents. Step 4: run; expect pass.**
- [ ] **Step 5: Verify: follow `docs/README.md` from a clean clone (fresh venv, `pip install -r requirements.txt`, `flask run`) and confirm the site starts without Node.**
- [ ] **Step 6: Commit** `docs: generated contract, route map and handoff checklist`.

---

## Self-review notes

- **Spec coverage:** section 5.1 seam: Tasks 2 and 19; 5.3 auth: Tasks 4 and 7; 5.4 contracts and privacy: Tasks 2, 6, 10; 5.5 partials and uploads: Tasks 5 to 14 and 8; 5.6 mock host: Task 4; 5.7 plans and hand-off: Task 6; 5.8 offline: Task 17; section 6 groups P, A, E, M, D, X: Tasks 5 and 6, 7, 8 to 11, 12 to 14 and 11, 15, 16; section 8 design system: Task 3; section 9 docs: Task 19; section 10 verification: harness in Task 4, budgets in Tasks 1 and 17, axe and Playwright in Task 18.
- **Removed from spec by the approved change:** billing and payment pages (former E13, M12 to M15), payment polling, payment receipt email. Only `billing.pricing` and the stub `billing.checkout` remain.
- **Contract between tasks:** model and Protocol additions are made by the task that owns the domain; the Services container in Task 2 already has a field for every service so later tasks never change it.
