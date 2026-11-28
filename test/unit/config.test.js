import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// src/config.js validates process.env when it is imported and exits on error,
// so each case runs it in a fresh child process with a controlled environment.
const configUrl = new URL('../../src/config.js', import.meta.url).href;
const appUrl = new URL('../../src/app.js', import.meta.url).href;
const cwd = fileURLToPath(new URL('../..', import.meta.url));

const baseEnv = {
  PATH: process.env.PATH,
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  LOG_LEVEL: 'silent',
};

function loadConfig(extra) {
  const script = `const { config } = await import(${JSON.stringify(configUrl)}); console.log(JSON.stringify(config));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd,
    env: { ...baseEnv, ...extra },
    encoding: 'utf8',
  });
  return { ok: r.status === 0, config: r.status === 0 ? JSON.parse(r.stdout) : null, stderr: r.stderr };
}

test('config: provider timeout exactly 5 s shorter than the lease is accepted (boundary)', () => {
  const r = loadConfig({ JOB_LEASE_SECONDS: '60', PROVIDER_TIMEOUT_MS: '55000' });
  assert.equal(r.ok, true, r.stderr);
  assert.equal(r.config.PROVIDER_TIMEOUT_MS, 55000);
});

test('config: a provider timeout less than 5 s shorter than the lease is rejected', () => {
  const r = loadConfig({ JOB_LEASE_SECONDS: '60', PROVIDER_TIMEOUT_MS: '55001' });
  assert.equal(r.ok, false);
  assert.match(r.stderr, /JOB_LEASE_SECONDS must exceed PROVIDER_TIMEOUT_MS by at least 5 seconds/);
});

test('config: defaults satisfy the lease rule and trust no proxy', () => {
  const r = loadConfig({});
  assert.equal(r.ok, true, r.stderr);
  assert.equal(r.config.TRUST_PROXY, 0);
  assert.equal(r.config.DATABASE_POOL_MAX, undefined);
});

test('config: DATABASE_POOL_MAX must be a positive integer', () => {
  assert.equal(loadConfig({ DATABASE_POOL_MAX: '5' }).config.DATABASE_POOL_MAX, 5);
  assert.equal(loadConfig({ DATABASE_POOL_MAX: '0' }).ok, false);
});

test('config: TRUST_PROXY is applied to the Express app', () => {
  const script = `const { createApp } = await import(${JSON.stringify(appUrl)});
    console.log(JSON.stringify(createApp().get('trust proxy')));
    process.exit(0);`;
  for (const [value, expected] of [
    [undefined, false],
    ['1', 1],
  ]) {
    const env = { ...process.env, LOG_LEVEL: 'silent' };
    if (value === undefined) delete env.TRUST_PROXY;
    else env.TRUST_PROXY = value;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd,
      env,
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout.trim().split('\n').at(-1)), expected);
  }
});
