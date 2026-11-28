import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, closeConnections } from '../helpers/setup.js';

after(closeConnections);

test('the UI is served with a strict Content-Security-Policy', async () => {
  const res = await request(app).get('/').expect(200);
  const csp = res.headers['content-security-policy'];
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /style-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('upgrade-insecure-requests is not sent outside production', async () => {
  // Over plain HTTP it makes Safari/WebKit rewrite every asset to https://,
  // and the app does not load (found by the WebKit browser tests).
  const res = await request(app).get('/').expect(200);
  assert.doesNotMatch(res.headers['content-security-policy'], /upgrade-insecure-requests/);
});
