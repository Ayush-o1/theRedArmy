# Configuration

All configuration comes from environment variables. They are read and validated once at startup by [`src/config.js`](../src/config.js). If one is missing or invalid, the process prints every problem and exits:

```text
Invalid environment configuration:
  - ENCRYPTION_KEY: ENCRYPTION_KEY must be 32 bytes, base64 encoded (openssl rand -base64 32)
```

The API (`npm start`), the worker (`npm run worker`) and the seed script all use the same validation, so each of them needs the required variables, even the ones it does not use itself.

## Where values come from

| Command                                                         | Reads                                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm start`, `npm run dev`, `npm run worker`, `npm run db:seed` | `.env` (if present), via Node's `--env-file-if-exists`                                                 |
| `npm run db:deploy`, `npm run db:migrate`                       | `.env`, via [`prisma.config.js`](../prisma.config.js)                                                  |
| `npm test`, `npm run test:unit`, `npm run test:db`              | `.env.test` (if present)                                                                               |
| `npm run test:e2e`                                              | `.env.test`, with `PORT=3100` set by [`playwright.config.js`](../playwright.config.js)                 |
| Docker Compose `full` profile                                   | Values written in [`docker-compose.yml`](../docker-compose.yml), plus `ENCRYPTION_KEY` from your shell |

**Variables already set in your shell take precedence over the file.** That is how CI and Docker supply their own values without an env file.

Templates: [`.env.example`](../.env.example) for development and [`.env.test.example`](../.env.test.example) for tests. Copy them to `.env` and `.env.test`. Both copies are ignored by Git.

## Reference

### Required

| Variable         | Format                                  | Example (safe to publish)                                                    | Purpose                                                                                                                                                                                                |
| ---------------- | --------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`   | PostgreSQL connection URL               | `postgresql://theredarmy:theredarmy@localhost:5433/theredarmy?schema=public` | Database for all data, including the job queue. The example matches the Postgres service in `docker-compose.yml`.                                                                                      |
| `ENCRYPTION_KEY` | 32 random bytes, base64 (44 characters) | generate with `openssl rand -base64 32`                                      | AES-256-GCM key for provider API keys stored in the database. **If it changes, stored provider keys can no longer be decrypted** and must be re-entered. Never reuse the same key across environments. |

### Optional

| Variable                      | Format                                                         | Default                    | Purpose                                                                                                                                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                    | `development`, `test` or `production`                          | `development`              | In `production` the session cookie is marked `Secure`, so login only works over HTTPS. Nothing else changes.                                                                                                                                                              |
| `PORT`                        | positive integer                                               | `3000`                     | API and UI port.                                                                                                                                                                                                                                                          |
| `REDIS_URL`                   | Redis URL, optionally with a database number                   | `redis://localhost:6379/0` | Token bucket for provider rate limits, and the login, signup and CI-API rate limits. Use a different database number (the `/1` at the end) for tests.                                                                                                                     |
| `ALLOW_PRIVATE_PROVIDER_URLS` | `true` or `false`                                              | `false`                    | Allow OpenAI-compatible provider URLs that resolve to private, loopback or link-local addresses. Needed for a model server on your machine (Ollama, LM Studio) and for the integration tests. Keep `false` anywhere others can save providers: it is the SSRF protection. |
| `LOG_LEVEL`                   | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` | `info`                     | pino log level. Logs are JSON; pipe them through `npx pino-pretty` to read them.                                                                                                                                                                                          |
| `SESSION_TTL_HOURS`           | positive integer                                               | `168` (7 days)             | How long a login session lasts.                                                                                                                                                                                                                                           |
| `WORKER_CONCURRENCY`          | integer 1–64                                                   | `4`                        | Jobs one worker process runs at the same time. Run more worker processes for more throughput; the shared rate limit still applies.                                                                                                                                        |
| `JOB_LEASE_SECONDS`           | integer ≥ 5                                                    | `60`                       | How long a worker may hold a job before the reaper may give it to another worker.                                                                                                                                                                                         |
| `PROVIDER_TIMEOUT_MS`         | integer ≥ 1000                                                 | `30000`                    | Timeout for each provider request.                                                                                                                                                                                                                                        |
| `TRUST_PROXY`                 | integer 0–10                                                   | `0`                        | Number of reverse proxies in front of the API whose `X-Forwarded-For` entries are trusted. Sets Express `trust proxy`. See [Behind a reverse proxy](#behind-a-reverse-proxy).                                                                                             |
| `DATABASE_POOL_MAX`           | integer 1–100                                                  | node-postgres default (10) | Maximum database connections per process. Lower it when a connection pooler caps clients (for example Supabase's session pooler). The API and each worker have their own pool.                                                                                            |

### Rule between the last two

`PROVIDER_TIMEOUT_MS + 5000` must be **less than or equal to** `JOB_LEASE_SECONDS × 1000`, so a provider call always ends at least 5 seconds before its lease expires. The margin covers the work around the call (cache lookup, rate-limit wait, saving the result). Otherwise a slow but healthy call could have its job reclaimed and run a second time. With the defaults, 30 000 + 5 000 ≤ 60 000.

For example, `JOB_LEASE_SECONDS=60` with `PROVIDER_TIMEOUT_MS=55000` is accepted (exactly 5 s apart), and `PROVIDER_TIMEOUT_MS=55001` is rejected. Both boundaries are covered by [`test/unit/config.test.js`](../test/unit/config.test.js).

## Not configured by environment

These are fixed in code; change the code if you need different values:

| Setting                       | Value                                       | Where                                   |
| ----------------------------- | ------------------------------------------- | --------------------------------------- |
| Login rate limit              | 10 attempts per 15 minutes per IP and email | `src/modules/auth/auth.routes.js`       |
| Signup rate limit             | 20 per hour per IP                          | `src/modules/auth/auth.routes.js`       |
| CI API rate limit             | 120 requests per minute per API key         | `src/modules/ci/ci.routes.js`           |
| Retries                       | up to 4 attempts per test case              | `prisma/schema.prisma` (`max_attempts`) |
| Backoff                       | full jitter, 1 s base, 60 s cap             | `src/engine/backoff.js`                 |
| Worker poll interval / reaper | 1 s / 15 s                                  | `src/engine/worker.js`                  |
| Request body limit            | 1 MB                                        | `src/app.js`                            |

Per-provider settings (requests per minute, prices, simulator behaviour) are stored in the database and edited in the UI or through the API.

## Behind a reverse proxy

Rate limits for login and signup are keyed on the client IP (`req.ip`). By default (`TRUST_PROXY=0`) Express uses the address of the TCP connection, which is right when clients connect directly.

Behind a reverse proxy or load balancer, that address is the proxy's, so every user would share one rate-limit counter. Set `TRUST_PROXY` to the **number of proxies in front of the app**. Express then takes the client IP from `X-Forwarded-For`, counting that many entries from the right, which are the ones your own proxies appended.

Do not set it higher than the real number of proxies: entries further left are written by the client and can be forged to dodge the limits. Each request log line includes the resolved `ip`, so you can check the setting after deploying: it should show your own public IP, not a proxy address. The hosted demo's value, and how it was verified, are in [deployment.md](deployment.md).

## Database TLS

TLS settings go in `DATABASE_URL`, which both node-postgres (at runtime) and the Prisma CLI (migrations) read. For a managed database whose certificate is signed by a private CA, verify the server against that CA rather than disabling verification:

```text
postgresql://USER:PASSWORD@HOST:5432/postgres?sslmode=verify-full&sslrootcert=/app/certs/supabase-prod-ca-2021.crt
```

The Docker image contains the public certificates in [`deploy/certs/`](../deploy/certs/) under `/app/certs/`. They are CA certificates, not secrets.
