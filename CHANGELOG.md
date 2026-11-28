# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-11-28

A product and documentation release. Research, the measured audit and the plan behind it: [docs/research-and-design-audit.md](docs/research-and-design-audit.md), [docs/PRODUCT_IMPROVEMENT_PLAN.md](docs/PRODUCT_IMPROVEMENT_PLAN.md).

### Added

- **Results that explain themselves.**
  - On the run page, each failing case shows its first failed check inline.
  - Cases that regressed against the baseline are tagged and have a _Regressed_ filter.
  - While a run is active, the page shows how many jobs are waiting, running and finished.
- **Word-level diff on the comparison page**, next to the failed checks on each side. Cases that passed in both runs are hidden until you ask for them.
- **Run history filters** for status, prompt and suite, using the existing API parameters. _New run_ is now a panel above the history.
- **Getting-started checklist** in each project, with completed steps ticked.
- **Create the example project:** builds the Monsoon Market example through the public API as the signed-in user, then starts both runs. The example data lives in `public/js/example-project.js` and is shared with `npm run db:seed`.
- **`GET /api/auth/session`:** the UI's startup probe. It answers `200` with `{ user: null }` when logged out, so a first visit no longer logs a failed request. `GET /api/auth/me` is unchanged.
- **Accessibility:**
  - a title per page;
  - focus moves to the page heading after navigation;
  - a skip link;
  - underlined links;
  - 24 px minimum targets;
  - table captions;
  - keyboard-scrollable output boxes;
  - run completion announced to assistive technology.
- **Design tokens** shared by the app and the website: `public/css/tokens.css`. Documented in `docs/design-system.md`.
- **Redesigned public website** with a product tour of real screens, built by `scripts/build-site.sh`.
- **Screenshot capture:** `scripts/capture-screenshots.js` regenerates the README and website screenshots from the running app.
- **New docs:** a documentation index (`docs/README.md`), an operations runbook (`docs/operations.md`) and the design system.
- **Browser tests:** axe checks (WCAG 2.0–2.2 A/AA) on every main page, the example-project flow and keyboard behaviour. `PW_ALL_BROWSERS=1` adds Firefox and WebKit.

### Changed

- **App visual identity:**
  - the red brand mark;
  - ink primary buttons;
  - monospaced section labels;
  - blue only for running, focus and selection.
- **Website performance:**
  - Removed the decorative full-hero gradient grid and the blurred header. They caused 1.8 s of Total Blocking Time on mobile.
  - The website's CSP now allows `connect-src 'self'`, so tools can read `robots.txt`.

### Fixed

- Horizontal page scrolling at phone widths on the runs, comparison and providers pages.
- A text colour below 4.5:1 contrast, and an undersized disclosure target on the providers page.

## [1.0.0] - 2026-11-28

The first tagged release, and the first public deployment.

### Application

- Prompts with immutable versions, test suites with deterministic checks (`contains`, `not_contains`, `equals`, `regex`, `is_json`, `json_field_equals`, `min_length`, `max_length`, `latency_under_ms`), and runs executed by background workers.
- PostgreSQL job queue (`run_cases`) with `FOR UPDATE SKIP LOCKED`, leases, a reaper and fencing; transactional run creation; single conditional finalization.
- Retries with full-jitter exponential backoff that honour `Retry-After`; a Redis token bucket per provider (Lua); exact-match response cache at temperature 0.
- Run comparison (regressed, fixed, still failing, added, removed) and a regression gate.
- CI API with project-scoped API keys and `Idempotency-Key` support.
- Simulated provider and OpenAI-compatible providers, with an SSRF guard on provider URLs.
- Session authentication with CSRF protection, scrypt password hashing, AES-256-GCM encryption of provider keys, strict CSP and rate limits.
- Web UI in plain HTML, CSS and JavaScript modules.

### Deployment

- Public website (`site/`) and demo instance on Render, with PostgreSQL on Supabase and Redis on Render Key Value. See [docs/deployment.md](docs/deployment.md).
- `src/all.js` (`npm run start:all`): applies migrations, then runs the API and a worker as two child processes in one container, for hosts without a separate background-worker service.
- `TRUST_PROXY` setting, so rate limits use the real client IP behind a reverse proxy.
- `DATABASE_POOL_MAX` setting, for connection poolers that cap clients.
- Database TLS verified against the provider's CA (`sslmode=verify-full`, CA certificate in `deploy/certs/`).
- Request log lines include the resolved client `ip`.
- `scripts/smoke-test.js` and a daily [production smoke test](.github/workflows/production-smoke.yml) workflow.

### Fixed

- The startup check between `PROVIDER_TIMEOUT_MS` and `JOB_LEASE_SECONDS` rejected a gap of exactly 5 seconds, although its message says "at least 5 seconds". A 5-second gap is now accepted, with boundary tests.

### Security

- `effect` (a dependency of the Prisma CLI) is overridden to 3.22.5 for [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) (ReDoS, fixed in 3.22.1). The newest Prisma 7 release still pins the vulnerable version.

### Documentation

- Setup, configuration, deployment, CI/CD, architecture, database, API, decisions, testing and learning guides; `SECURITY.md` and `CONTRIBUTING.md`.

[1.1.0]: https://github.com/Ayush-o1/theRedArmy/releases/tag/v1.1.0
[1.0.0]: https://github.com/Ayush-o1/theRedArmy/releases/tag/v1.0.0
