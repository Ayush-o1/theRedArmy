// End-to-end smoke test against a running deployment, through the public API
// only:  node scripts/smoke-test.js https://your-host
//
// It checks health and security headers, then signs up a throwaway account and
// drives a real regression scenario through the worker:
//   v1 of a prompt passes 3/3 cases, v2 drops a variable, and the v2 run
//   compared with v1 must report 3 regressions and a failed gate.
// It also exercises the CI API (idempotent run creation) and finally deletes
// the project it created. It uses only the built-in simulator provider, so it
// makes no paid model calls. Exits non-zero on the first failed check.
//
// Optional: SMOKE_EMAIL and SMOKE_PASSWORD reuse one account (log in, or sign
// up if it does not exist yet) instead of creating a new one per run. Empty
// values count as unset. GETs are retried on network errors (not on HTTP errors).

const base = (process.argv[2] ?? process.env.SMOKE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const TIMEOUT_MS = 120_000;

let cookie = '';
let csrf = '';
let passed = 0;

function check(cond, label, detail = '') {
  if (!cond) {
    console.error(`FAIL  ${label}${detail ? `: ${detail}` : ''}`);
    process.exit(1);
  }
  passed++;
  console.log(`ok    ${label}`);
}

async function send(method, path, init) {
  // A dropped connection on the client's side is not an application failure.
  // Retry only GETs: repeating a POST could create a second resource.
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(base + path, { method, redirect: 'manual', ...init });
    } catch (err) {
      if (method !== 'GET' || attempt === 3) throw err;
      console.log(`      (network error on GET ${path}: ${err.cause?.code ?? err.message}; retrying)`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function call(method, path, { body, headers = {}, auth = true } = {}) {
  const res = await send(method, path, {
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(auth && cookie ? { cookie } : {}),
      ...(auth && csrf && method !== 'GET' ? { 'x-csrf-token': csrf } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON body (the HTML page).
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function waitForRun(projectId, runId) {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { json } = await call('GET', `/api/projects/${projectId}/runs/${runId}`);
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(json.run.status)) return json.run;
    await new Promise((r) => setTimeout(r, 1500));
  }
  check(false, `run ${runId} finished within ${TIMEOUT_MS / 1000}s`, 'is the worker running?');
}

console.log(`Smoke test against ${base}\n`);

// --- Health and HTTP hardening ---------------------------------------------
const health = await call('GET', '/api/health', { auth: false });
check(health.status === 200 && health.json?.status === 'ok', 'health: database and redis ok', health.text);

const page = await call('GET', '/', { auth: false });
check(page.status === 200 && page.text.includes('<div id="app"'), 'UI: index page served');
const csp = page.headers.get('content-security-policy') ?? '';
check(csp.includes("script-src 'self'") && csp.includes("frame-ancestors 'none'"), 'headers: strict CSP');
check(page.headers.get('x-content-type-options') === 'nosniff', 'headers: nosniff');
check(!page.headers.get('x-powered-by'), 'headers: no X-Powered-By');
if (base.startsWith('https://')) {
  check(/max-age=\d+/.test(page.headers.get('strict-transport-security') ?? ''), 'headers: HSTS over HTTPS');
}

const cors = await call('GET', '/api/health', { auth: false, headers: { origin: 'https://evil.example' } });
check(!cors.headers.get('access-control-allow-origin'), 'CORS: no cross-origin access granted');

const missing = await call('GET', '/api/does-not-exist', { auth: false });
check(missing.status === 404 && missing.json?.error?.code === 'not_found', 'unknown API route: JSON 404');

const anon = await call('GET', '/api/projects', { auth: false });
check(anon.status === 401, 'projects without a session: 401');

// --- Account -----------------------------------------------------------------
const email =
  process.env.SMOKE_EMAIL || `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
const password = process.env.SMOKE_PASSWORD || `smoke-${crypto.randomUUID()}`;
let auth = await call('POST', '/api/auth/login', { body: { email, password } });
if (auth.status === 401)
  auth = await call('POST', '/api/auth/signup', { body: { email, name: 'Smoke Test', password } });
check([200, 201].includes(auth.status) && auth.json?.csrfToken, 'account: signed in', auth.text);
csrf = auth.json.csrfToken;
const setCookieSecure = base.startsWith('https://');
if (setCookieSecure) check(cookie.startsWith('pg_session='), 'account: session cookie set');

const noCsrf = await call('POST', '/api/projects', {
  body: { name: 'x' },
  headers: { 'x-csrf-token': 'wrong' },
});
check(noCsrf.status === 403, 'CSRF: write with a wrong token is rejected');

// --- Regression scenario -------------------------------------------------------
const project = (await call('POST', '/api/projects', { body: { name: `smoke ${new Date().toISOString()}` } }))
  .json.project;
check(project?.id, 'project created');
const p = `/api/projects/${project.id}`;

try {
  const provider = await call('POST', `${p}/providers`, {
    body: {
      name: 'simulator',
      kind: 'SIMULATED',
      model: 'echo-1',
      requestsPerMinute: 600,
      // Fail the first attempt of every call, so the retry path runs too.
      settings: { latencyMs: 100, mode: 'echo', failUntilAttempt: 1 },
    },
  });
  check(provider.status === 201, 'simulator provider created', provider.text);

  const prompt = await call('POST', `${p}/prompts`, {
    body: { name: 'greeting', version: { template: 'Hello {{name}}, your order {{order_id}} has shipped.' } },
  });
  check(prompt.status === 201, 'prompt v1 created', prompt.text);
  const v1 = prompt.json.prompt.versions[0].id;

  const cases = ['A-1001', 'A-1002', 'A-1003'].map((id, i) => ({
    name: `case-${i + 1}`,
    variables: { name: `Customer ${i + 1}`, order_id: id },
    assertions: [{ type: 'contains', value: id }],
  }));
  const suite = await call('POST', `${p}/suites`, { body: { name: 'orders', cases } });
  check(suite.status === 201, 'suite with 3 cases created', suite.text);

  const runBody = {
    suiteId: suite.json.suite.id,
    providerConfigId: provider.json.provider.id,
    useCache: false,
  };
  const r1 = await call('POST', `${p}/runs`, { body: { ...runBody, promptVersionId: v1 } });
  check(r1.status === 202, 'run v1 queued (202)', r1.text);
  const run1 = await waitForRun(project.id, r1.json.run.id);
  check(
    run1.status === 'COMPLETED' && run1.progress.PASSED === 3,
    'worker: v1 run completed, 3/3 passed',
    JSON.stringify(run1.progress),
  );

  const v2 = await call('POST', `${p}/prompts/${prompt.json.prompt.id}/versions`, {
    body: { template: 'Hello {{name}}, your order has shipped.' },
  });
  check(v2.status === 201, 'prompt v2 created (drops the order number)');

  const r2 = await call('POST', `${p}/runs`, {
    body: { ...runBody, promptVersionId: v2.json.version.id, baselineRunId: run1.id },
  });
  const run2 = await waitForRun(project.id, r2.json.run.id);
  check(run2.status === 'COMPLETED' && run2.progress.FAILED === 3, 'worker: v2 run completed, 3/3 failed');
  check(
    run2.comparison?.regressed === 3,
    'comparison: 3 regressions against v1',
    JSON.stringify(run2.comparison),
  );
  check(run2.gate?.status === 'failed', 'gate: failed');

  // --- CI API ----------------------------------------------------------------
  const key = await call('POST', `${p}/api-keys`, { body: { name: 'smoke' } });
  check(key.status === 201 && key.json.key, 'CI API key created');
  const ciHeaders = { authorization: `Bearer ${key.json.key}`, 'idempotency-key': `smoke-${Date.now()}` };
  const ciBody = { prompt: 'greeting', suite: 'orders', provider: 'simulator', baseline: 'previous' };
  const c1 = await call('POST', '/api/v1/runs', { body: ciBody, headers: ciHeaders, auth: false });
  check(c1.status === 202, 'CI API: run created (202)', c1.text);
  const c2 = await call('POST', '/api/v1/runs', { body: ciBody, headers: ciHeaders, auth: false });
  check(
    c2.status === 200 &&
      c2.headers.get('idempotent-replayed') === 'true' &&
      c2.json.run.id === c1.json.run.id,
    'CI API: retry with the same Idempotency-Key returns the same run',
  );
  await waitForRun(project.id, c1.json.run.id);
  const ci = await call('GET', `/api/v1/runs/${c1.json.run.id}`, { headers: ciHeaders, auth: false });
  // "previous" = the latest completed run of an earlier version (v1), so the
  // CI gate must fail with the same 3 regressions.
  check(
    ci.json.run.gate?.status === 'failed' && ci.json.run.comparison?.regressed === 3,
    'CI API: gate failed with 3 regressions against v1',
    JSON.stringify(ci.json.run.gate),
  );
  await call('DELETE', `${p}/api-keys/${key.json.apiKey.id}`);
} finally {
  const del = await call('DELETE', p);
  check(del.status === 204, 'cleanup: smoke project deleted');
}

console.log(`\nAll ${passed} checks passed.`);
