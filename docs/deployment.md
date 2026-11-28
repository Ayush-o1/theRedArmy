# Deployment

This page describes how the public demo is hosted, why it is shaped this way, and how to run your own instance. For local setup see [setup.md](setup.md); for every environment variable see [configuration.md](configuration.md).

## The public demo

| What                  | URL                                                                           |
| --------------------- | ----------------------------------------------------------------------------- |
| Website               | <https://theredarmy.onrender.com>                                             |
| Application (UI, API) | <https://theredarmy-app.onrender.com>                                         |
| Health check          | <https://theredarmy-app.onrender.com/api/health>                              |
| CI API                | `https://theredarmy-app.onrender.com/api/v1` (API key from **Settings & CI**) |

Anyone can create an account. Use the built-in simulator provider; **do not enter real provider API keys or confidential prompts**, because this is a shared demo with no availability guarantee, and data may be reset.

### Topology

```mermaid
flowchart LR
  V[Visitor] -->|HTTPS| S[Website<br/>Render static site]
  V -->|HTTPS| W
  subgraph Render, Singapore
    W[Web service: Docker<br/>node src/all.js<br/>API + worker] -->|private network| R[(Key Value<br/>Redis-compatible)]
  end
  W -->|TLS, CA-verified<br/>session pooler| P[(Supabase PostgreSQL<br/>Singapore)]
```

| Component      | Where                                                | Notes                                                                                                                                                                                                 |
| -------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website        | Render static site, built from [`site/`](../site/)   | Plain HTML and CSS on Render's CDN. Build command `sh scripts/build-site.sh` copies the screenshots from `docs/images/` and the design tokens from `public/css/tokens.css`; publish directory `site`. |
| API and worker | Render web service (free), Docker, region Singapore  | One container runs [`src/all.js`](../src/all.js): migrations, then the API and one worker as two processes                                                                                            |
| PostgreSQL     | Supabase (free), region `ap-southeast-1` (Singapore) | Reached through the Supavisor session pooler with TLS verified against Supabase's CA                                                                                                                  |
| Redis          | Render Key Value (free), region Singapore            | No public endpoint: the IP allow-list is empty, so only services in the same Render workspace and region can connect                                                                                  |
| Deploys        | Render auto-deploys `main` after every push          | Both the website and the application                                                                                                                                                                  |

### Why one container runs both processes

Locally and with Docker Compose, the API and the worker are separate processes, and that is still the design. The free Render plan has web services but no background-worker services, so [`src/all.js`](../src/all.js) starts both as **child processes** inside one container:

1. `prisma migrate deploy` runs first. It applies only committed migrations and holds an advisory lock, so running it on every start is safe.
2. `src/server.js` and `src/worker.js` start as two separate Node.js processes, exactly as `npm start` and `npm run worker` would.
3. If either exits, the other is stopped and the container exits non-zero, so Render restarts the whole container rather than leaving half the system running.
4. On `SIGTERM` (deploys, restarts) both children shut down gracefully.

Nothing about the queue changes. Jobs live in PostgreSQL. If the container is stopped mid-run, the leases of jobs it held expire and the reaper of the next worker returns them to the queue.

On a paid plan you would run the worker as its own service instead (same image, command `node src/worker.js`) and scale it independently.

### Free-tier behaviour

- **The application sleeps after about 15 minutes without HTTP traffic.** The first request after that takes up to about a minute while the container starts. The worker sleeps with it. Runs can only be started through the API, which wakes the service, so no queued work is stranded.
- **The website does not sleep**: it is static files on a CDN.
- **Supabase pauses free projects after a period of inactivity.** The [production smoke test](#production-smoke-test) runs daily, which keeps the database in use. If the project is paused anyway, it must be restored from the Supabase dashboard.
- **Key Value on the free plan has no persistence.** That is acceptable here: Redis holds only rate-limit counters and token buckets, which rebuild themselves. All durable data is in PostgreSQL.

## Configuration

Set in the Render service's environment (values are never committed):

| Variable                      | Value or source                                                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                    | `production` (session cookie gets `Secure`)                                                                                            |
| `DATABASE_URL`                | Supabase session pooler URL for the `theredarmy_app` role, with `sslmode=verify-full&sslrootcert=/app/certs/supabase-prod-ca-2021.crt` |
| `DATABASE_POOL_MAX`           | `5` (the API and the worker each have a pool; the session pooler caps clients)                                                         |
| `REDIS_URL`                   | Internal URL of the Key Value instance                                                                                                 |
| `ENCRYPTION_KEY`              | 32 random bytes, generated for this deployment only                                                                                    |
| `TRUST_PROXY`                 | `3`, measured; see [Client IPs](#client-ips-behind-renders-proxy)                                                                      |
| `ALLOW_PRIVATE_PROVIDER_URLS` | `false` (SSRF protection stays on)                                                                                                     |
| `LOG_LEVEL`                   | `info`                                                                                                                                 |

`PORT` is provided by Render. The Docker command is `node src/all.js`, and the health-check path is `/api/health`.

### Database

The application does not use Supabase's `postgres` role. It has its own role, `theredarmy_app`:

```sql
CREATE ROLE theredarmy_app LOGIN PASSWORD '…' CONNECTION LIMIT 30;   -- not superuser, no BYPASSRLS
GRANT USAGE, CREATE ON SCHEMA public TO theredarmy_app;
```

The role owns the tables its migrations create, and holds no other privileges.

Supabase also publishes a REST API (PostgREST) for the `public` schema, used by its client libraries with a public "anon" key. theRedArmy does not use it, and its tables must not be reachable through it:

- Supabase's default grants to the `anon` and `authenticated` roles apply only to objects created by Supabase's own roles. Tables created by `theredarmy_app` carry no grants for them.
- Row-level security is also enabled on every application table, with no policies, so those roles could not read rows even if a grant were added later. The owner role, which the application uses, is not subject to it.

```sql
-- run as postgres after migrations, and again after a migration adds a table
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tableowner = 'theredarmy_app' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
```

The check: a request to `https://<project>.supabase.co/rest/v1/users` with the anon key must be refused.

### TLS to the database

Supabase's certificates are signed by Supabase's own root CA, which is not in Node's default trust store. Instead of turning verification off, the image contains that public CA certificate ([`deploy/certs/supabase-prod-ca-2021.crt`](../deploy/certs/supabase-prod-ca-2021.crt), downloaded from Supabase and checked against the certificate chain the pooler presents), and `DATABASE_URL` verifies the server against it (`sslmode=verify-full`). Both node-postgres and the Prisma CLI honour `sslrootcert`. A connection with a different CA is refused.

The project's direct database host has only an IPv6 address (no `A` record), so the connection goes through the Supavisor **session** pooler (port 5432), which is reachable over IPv4. Session mode keeps one server connection per client connection, so `FOR UPDATE SKIP LOCKED` inside transactions and Prisma's migration advisory lock behave as they do against PostgreSQL directly.

### Client IPs behind Render's proxy

Requests reach the container through three proxies: Cloudflare's edge, then two Render proxies. Each appends to `X-Forwarded-For`, and none removes what the client sent. So `TRUST_PROXY` must be exactly `3`: Express then skips the three proxy entries and uses the address Cloudflare recorded for the client. Anything the client put further left, including a forged header, is ignored.

The value was measured on the deployed service, not assumed (2026-11-28). The same machine sent one normal request and one with a forged `X-Forwarded-For: 203.0.113.77`, and the `ip` field in the request logs was compared with that machine's public IP:

| `TRUST_PROXY` | Logged `ip` (normal and forged request)  | Meaning                                                     |
| ------------- | ---------------------------------------- | ----------------------------------------------------------- |
| `1`           | `10.24.x.x` (Render-internal)            | Every client would share a few proxy addresses' rate limits |
| `2`           | `104.22.x.x` (a Cloudflare edge address) | Clients behind the same edge node would share a counter     |
| `3`           | the client's real public IP, both times  | Correct; the forged value was ignored                       |

If Render changes its routing, the hop count can change. Repeat this check (it needs only the request logs) after platform changes, and if the logged `ip` stops matching the client.

## Production smoke test

[`scripts/smoke-test.js`](../scripts/smoke-test.js) checks a deployment through its public API only:

```bash
node scripts/smoke-test.js https://theredarmy-app.onrender.com
```

It checks the health endpoint, security headers (CSP, HSTS, `nosniff`), that no CORS access is granted, 404 and 401 handling and CSRF rejection. Then it drives a real regression scenario through the worker: v1 of a prompt passes 3/3, v2 drops a variable, and the v2 run must show 3 regressions and a failed gate. It also checks that a CI API request repeated with the same `Idempotency-Key` returns the same run. It uses only the simulator and deletes the project it creates.

The [Production smoke test](../.github/workflows/production-smoke.yml) workflow runs it every day and can be started by hand from the Actions tab. If the repository secrets `SMOKE_EMAIL` and `SMOKE_PASSWORD` are set, it signs in with that one dedicated account (creating it on the first run). Without them, each run signs up a new throwaway account; its project is deleted afterwards, but the account remains, because there is no account-deletion endpoint.

## Verification record

### Release 1.0 (first deploy, 2026-11-28)

What was checked on the live deployment after the first deploy of `main`:

| Check                                    | Result                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Migrations                               | Applied by `src/all.js` on first start (`20261107040058_init`)                                              |
| Health                                   | `GET /api/health` → `200`, database `ok`, redis `ok`                                                        |
| `scripts/smoke-test.js` against the demo | 27/27 checks passed, including HSTS, real runs through the worker with retries, the gate and the CI API     |
| Restart                                  | Created an account and project, restarted the service, logged in again: the project was still there         |
| Client IP behind the proxies             | `TRUST_PROXY=3`, measured as above                                                                          |
| Supabase REST API                        | `GET /rest/v1/<table>` with the public key → permission denied (`42501`) for every application table tested |
| Supabase security advisor                | No findings                                                                                                 |
| Row-level security                       | Enabled on 13 of 13 tables                                                                                  |
| Application logs                         | No errors. The only warnings were the smoke test's deliberate simulated `503`s being retried                |
| Website                                  | All pages and assets `200` over HTTPS; no console errors at 1440, 820 and 375 px                            |

The website is served with `Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy` and `Permissions-Policy`, set as Render static-site headers, plus Render's own HSTS and `nosniff`.

### Release 1.1 (commit `2fa21fc`, 2026-11-28)

| Check                                       | Result                                                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Deploys                                     | Both services live on the merge commit; CI green on `main`                                               |
| Website build                               | `sh scripts/build-site.sh` (tokens and AVIF screenshots served; all assets `200`)                        |
| `scripts/smoke-test.js`                     | 27/27                                                                                                    |
| `e2e/experience.spec.js` against production | 2/2 in Chromium and 2/2 in WebKit: example project to 7 regressions, axe on every main page, keyboard    |
| `GET /api/auth/session` logged out          | `200 {"user":null,"csrfToken":null}`                                                                     |
| CSP                                         | App still sends `upgrade-insecure-requests` (production only); website CSP includes `connect-src 'self'` |

Lighthouse 12 on production, before → after 1.1:

| Page    | Preset  | Performance | Accessibility | Best practices | SEO      | Notes                              |
| ------- | ------- | ----------- | ------------- | -------------- | -------- | ---------------------------------- |
| Website | mobile  | 70 → 99     | 100 → 100     | 100 → 100      | 92 → 100 | TBT 1,810 → 50 ms; LCP 1.3 → 1.6 s |
| Website | desktop | 100 → 98    | 100 → 100     | 100 → 100      | 92 → 100 | LCP 0.4 → 0.7 s                    |
| App     | mobile  | 99 → 98     | 96 → 100      | 96 → 100       | 100      | LCP 1.4 s, CLS 0.017               |
| App     | desktop | 99 → 99     | 96 → 100      | 96 → 100       | 100      |                                    |

The website's LCP rose slightly because the page now shows real screenshots; it stays well inside the 2.5 s "good" threshold.

## Deploying changes

- Merge to `main`. Render builds the Docker image and the website and deploys them; the container applies any new migrations on start.
- A failed build or a failing health check leaves the previous version serving.
- Rollback: redeploy an earlier deploy from the Render dashboard. Migrations are not rolled back automatically, so a rollback across a schema change needs care. Keep migrations backward compatible (add columns before using them, remove them a release later).

## Running your own instance

Any host that runs a Docker container, PostgreSQL and Redis works:

- **One machine:** `docker compose --profile full up --build` runs PostgreSQL, Redis, migrations, the API and a worker (see [setup.md](setup.md)).
- **Separate services (recommended when you can):** one image, two commands: `node src/server.js` for the API (behind HTTPS) and `node src/worker.js` for as many workers as you need. Run `npx prisma migrate deploy` before starting new code.
- **One service:** `node src/all.js`, as the demo does.

Before exposing an instance:

- set `NODE_ENV=production` and serve it over HTTPS only (the session cookie is `Secure`);
- generate a new `ENCRYPTION_KEY` for it, and keep it in the platform's secret store;
- set `TRUST_PROXY` to the number of proxies in front of the app, and check the logged `ip`;
- keep `ALLOW_PRIVATE_PROVIDER_URLS=false`;
- never run `npm run db:seed` against it: the seeded demo password is public;
- make Redis and the database reachable only from the application.

## Known limitations of the demo

- Free-tier instances: cold starts, 512 MB of memory, one worker process, no availability guarantee.
- No custom domain; the URLs are Render's `onrender.com` subdomains.
- No backups beyond what the Supabase free plan provides.
- Logs are kept only as long as Render's free plan keeps them, and there is no external monitoring or alerting apart from the daily smoke test.
