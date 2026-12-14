# Build status

Last updated 14 December 2026. The frontend is built task by task from the [build plan](superpowers/plans/2026-12-13-nextjs-build.md). Each task is reviewed before the next starts.

## Done

| Task | What it covers |
|---|---|
| 1 | Project setup, fonts, focus styles, skip link, secrets check |
| 2 | Typed contracts with the backend, formatters, sample-data services |
| 3 | Design system: buttons, forms, cards, layouts, style guide |
| 4 | Home page, job search with filters, job detail |
| 5 | Sessions, role guards, demo accounts, /dev toolbar |
| 6 | Company pages, engineer profiles, pricing, about, help, contact, terms, privacy, error pages, sitemap |
| 7 | Log in, sign up, two-step codes, email and phone checks, password reset |

## In progress

Task 7 fix round. It replaces the shared per-address sign-in limit with per-account limits, so one person cannot lock everyone out of login when the proxy setting is missing. It also moves focus to the first error, makes social sign-in a POST, and ties two sign-up calls to a short-lived token. Unit tests pass. The browser tests and the review are still to run.

## Still to build

| Task | What it covers |
|---|---|
| 8 | File uploads, profile builder, applying for jobs |
| 9 | Engineer area: applications, saved jobs, alerts |
| 10 | Notifications and settings |
| 11 | Messages and interviews |
| 12 | Employer dashboard, company setup, team |
| 13 | Employer job posting |
| 14 | Applicant pipeline and candidates |
| 15 | Admin area |
| 16 | Email templates |
| 17 | Installable app, caching, size budgets |
| 18 | Full browser test sweep, dead-link and accessibility checks |
| 19 | Handover documentation |

## Notes for the backend developer

- Every backend call is listed in `web/src/contracts/endpoints.ts`, with the shapes in `web/src/contracts/`.
- Payments are out of scope here. The pricing page and a placeholder checkout are built. M-Pesa and Visa belong to the payments developer.
- The backend should also throttle the contact form, sign-in, sign-up and password reset. The frontend limits are counted per server.

## Deployment settings

These are in `web/.env.example`:

- `SITE_URL` must be set for a production build. The build fails without it.
- `TRUSTED_PROXY_HOPS` is the number of reverse proxies in front of the site. Leave it at 0 if unsure. The server warns at startup when it is unset.
- `SESSION_SECRET` must be a random string of at least 32 characters.
