# Operations runbook

Day-to-day procedures for the public demo described in [deployment.md](deployment.md). Commands use the [Render CLI](https://render.com/docs/cli) (`render login` once) and `curl`; dashboard steps work too. No secret values belong in this file, in tickets or in chat.

## The services

| Name               | Platform                    | What it runs                                                  |
| ------------------ | --------------------------- | ------------------------------------------------------------- |
| `theredarmy`       | Render static site          | The website, built from `site/` by `sh scripts/build-site.sh` |
| `theredarmy-app`   | Render web service (Docker) | `node src/all.js`: migrations, then the API and one worker    |
| `theredarmy-redis` | Render Key Value            | Rate-limit counters and token buckets; no public endpoint     |
| `theredarmy`       | Supabase project            | PostgreSQL, reached as the `theredarmy_app` role              |

`render services` lists the Render ones with their ids.

## Is it healthy?

```bash
curl -s https://theredarmy-app.onrender.com/api/health
# {"status":"ok","checks":{"database":"ok","redis":"ok"}}   HTTP 200
node scripts/smoke-test.js https://theredarmy-app.onrender.com   # 27 checks, about a minute
```

`503` with `"degraded"` names the dependency that is down. The [Production smoke test](../.github/workflows/production-smoke.yml) workflow runs the second command daily; a red run there is the first alert you will get.

A free instance that has been idle answers its first request after up to a minute. That is a cold start, not an outage.

## Deploy and roll back

- **Deploy:** merge a pull request into `main`. Render builds and deploys both services; `src/all.js` applies new migrations on start. Watch with `render deploys list <service-id>` or the dashboard.
- **A failed build or health check** leaves the previous version serving. Read the build log in the dashboard.
- **Roll back:** in the dashboard, open an earlier deploy and choose _Rollback_. Migrations are not reverted. A migration that only adds columns or tables is safe to roll back over; one that drops or renames needs a follow-up migration instead.
- **Restart without deploying:** `render restart <service-id>`. Data lives in PostgreSQL, so a restart loses nothing; jobs leased by the stopped worker return to the queue when their lease expires.

## Logs

```bash
render logs -r <service-id> --start 2026-11-28T10:00:00Z --text "error"
```

Application logs are JSON lines (pino). Useful fields:

| Field                        | Meaning                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| `requestId`                  | Also sent to the client as `X-Request-Id`, and included in every `500` response body |
| `ip`                         | The client address used for rate limits (see below)                                  |
| `level`                      | `30` info, `40` warn, `50` error. Retried provider errors are `40` and are normal    |
| `runId`, `jobId`, `workerId` | On worker lines; follow one run through claim, retries and completion                |

To investigate a user-reported error, ask for the request id from the error message and search for it.

## Common incidents

| Symptom                                       | Likely cause and action                                                                                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Health shows `database: down`                 | Supabase project paused (free plan, inactivity) or unreachable. Restore it in the Supabase dashboard; the app reconnects on its own.                                                             |
| Health shows `redis: down`                    | Key Value instance unavailable. Provider calls wait and retry (rate limiter fails closed); login keeps working (its limiter fails open). Check the instance in the Render dashboard.             |
| Runs stay `QUEUED`                            | The worker is not running. Logs should show `start-all: api and worker started` and `worker started` after each start. If the worker died, `src/all.js` exits and Render restarts the container. |
| Every user hits the login rate limit together | `TRUST_PROXY` is wrong for the current proxy chain. Re-measure it (next section).                                                                                                                |
| Migrations fail on start                      | The container exits before starting the API; the previous deploy keeps serving. The log shows the Prisma error. Fix with a new migration, never by editing an applied one.                       |

## Check the client IP setting (`TRUST_PROXY`)

Requests pass through Cloudflare and two Render proxies, so the demo uses `TRUST_PROXY=3`. To re-check after platform changes:

```bash
curl -s "https://theredarmy-app.onrender.com/api/health?probe=plain" >/dev/null
curl -s -H "X-Forwarded-For: 203.0.113.77" "https://theredarmy-app.onrender.com/api/health?probe=forged" >/dev/null
curl -s https://api.ipify.org   # your public IPv4
render logs -r <service-id> --text "probe=" --limit 5
```

Both log lines must show your public IP. A `10.x` address means the value is too low by at least one; a Cloudflare edge address (the measurement on 2026-11-28 showed `104.22.x.x`) means too low by one; `203.0.113.77` means too high.

## Check that the database is not exposed

Supabase also serves a REST API for the `public` schema. The application's tables must not be readable through it:

```bash
curl -s "https://<project-ref>.supabase.co/rest/v1/users?select=id&limit=1" -H "apikey: <publishable key>"
# {"code":"42501", ... "permission denied" ...}
```

The publishable key is public by design (Supabase dashboard → Project settings → API). After a migration adds a table, re-run the row-level-security statement in [deployment.md](deployment.md#database) as the `theredarmy_app` role, and check the Supabase security advisor.

## Secrets

Values live only in the Render service's environment and in Supabase. Rotation:

| Secret             | How to rotate                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Database password  | `ALTER ROLE theredarmy_app PASSWORD '<new>'` in the Supabase SQL editor (as `postgres`), then update `DATABASE_URL` on `theredarmy-app` and redeploy. Expect failed connections between the two steps. |
| `ENCRYPTION_KEY`   | There is no re-encryption procedure. A new key makes stored provider API keys unreadable, so their owners must enter them again. Rotate only if the key leaked.                                        |
| CI API keys        | Owned by users: revoke under **Settings & CI** and create a new one.                                                                                                                                   |
| Smoke-test account | Optional repository secrets `SMOKE_EMAIL` and `SMOKE_PASSWORD` (`gh secret set …`). Without them the workflow signs up a throwaway account each run.                                                   |

## Website headers

The static site's security headers are set in Render (dashboard → `theredarmy` → _Headers_), not in the repository:

- `Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
- `X-Frame-Options: DENY`;
- `Referrer-Policy: strict-origin-when-cross-origin`;
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

Render adds HSTS and `X-Content-Type-Options: nosniff` itself. The site has no JavaScript; if you add a script, `script-src` must be added on purpose.
