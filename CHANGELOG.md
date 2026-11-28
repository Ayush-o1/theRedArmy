# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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

[1.0.0]: https://github.com/Ayush-o1/theRedArmy/releases/tag/v1.0.0
