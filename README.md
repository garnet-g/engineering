# Engineers Co

A job platform where engineers find work and employers find engineers. It covers civil, electrical, mechanical, software and related disciplines, and is built for Kenya and the wider African market.

Engineers build a profile with their discipline, registration number, certifications and software skills, then search and apply for roles. Employers are verified before they can post, then manage applicants in one place.

## Tech stack

### Frontend (`web/`)

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript (strict) |
| Server logic | Server Components and Server Actions. Next acts as the backend-for-frontend, so the browser never calls the API directly |
| Sessions | iron-session sealed cookie holding the backend session id |
| Validation | zod |
| Styling | Tailwind CSS, self-hosted fonts |
| Testing | Vitest and React Testing Library; Playwright and axe |

The earlier Flask and Jinja2 version is kept in `frontend/` as a reference only.

### Backend

| Layer | Choice |
|---|---|
| Language | Python 3.12 |
| Framework | Flask 3 with Blueprints (modular monolith) |
| Database | PostgreSQL 16, with SQLAlchemy 2 and Alembic |
| Cache and queues | Redis |
| Background jobs | Celery and Celery Beat |
| Search | PostgreSQL full-text search and pg_trgm (OpenSearch later) |
| File storage | S3-compatible object storage |
| Auth | Flask-Login, JWT for the API, Google and LinkedIn OAuth2 |
| Payments | M-Pesa and Visa card (owned by the payments developer) |
| Email, SMS | Brevo, SES or SendGrid; Africa's Talking |
| Serving | Gunicorn behind Nginx, Cloudflare in front |
| Infrastructure | Docker, GitHub Actions |
| Monitoring | Sentry, Prometheus and Grafana |

## Running the frontend

```
cd web
npm install
copy .env.example .env.local
npm run dev
```

Open http://localhost:3000. In development the site runs on built-in sample data, so no backend is needed. Demo accounts and a scenario switcher are at http://localhost:3000/dev.

## Documentation

- [Build status](docs/build-status.md)
- [Frontend design spec](docs/superpowers/specs/2026-12-12-frontend-design.md) and [Next.js changes](docs/superpowers/specs/2026-12-13-nextjs-frontend-design.md)
- [Build plan](docs/superpowers/plans/2026-12-13-nextjs-build.md)
- [Frontend Tech Stack](Frontend%20Tech%20Stack%20-%20Engineers%20Job%20Platform.docx)
- [Backend Tech Stack](Backend%20Tech%20Stack%20-%20Engineers%20Job%20Platform.docx)

## Status

Frontend in progress: 9 of 19 build tasks done, Task 10 in progress. See [build status](docs/build-status.md).
