import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertAdminCsrf, isHttpsRequest, sessionCookieFlags } from '../api/_lib/auth.js';

const mkReq = (headers: Record<string, string>, method = 'POST') =>
  ({ method, headers, query: {}, socket: {} }) as any;

test('isHttpsRequest and sessionCookieFlags emit Partitioned Secure SameSite=None over HTTPS even if INSECURE_COOKIES=1', () => {
  const prev = process.env.INSECURE_COOKIES;
  process.env.INSECURE_COOKIES = '1';
  try {
    const proxied = mkReq({ 'x-forwarded-proto': 'https', host: 'ais-dev.run.app' });
    assert.equal(isHttpsRequest(proxied), true);
    assert.equal(sessionCookieFlags(proxied), '; HttpOnly; Secure; SameSite=None; Partitioned');

    const byOrigin = mkReq({ origin: 'https://ais-dev.run.app', host: 'ais-dev.run.app' });
    assert.equal(isHttpsRequest(byOrigin), true);
    assert.equal(sessionCookieFlags(byOrigin), '; HttpOnly; Secure; SameSite=None; Partitioned');

    const localHttp = mkReq({ host: 'localhost:3000', origin: 'http://localhost:3000' });
    assert.equal(isHttpsRequest(localHttp), false);
    assert.equal(sessionCookieFlags(localHttp), '; HttpOnly; SameSite=Lax');
  } finally {
    if (prev === undefined) delete process.env.INSECURE_COOKIES;
    else process.env.INSECURE_COOKIES = prev;
  }
});

test('assertAdminCsrf enforces X-Requested-With and matching Origin host on mutations', () => {
  assert.doesNotThrow(() =>
    assertAdminCsrf(mkReq({ 'x-requested-with': 'portfolio-admin', origin: 'https://ais-dev.run.app', host: 'ais-dev.run.app' })),
  );
  assert.doesNotThrow(() =>
    assertAdminCsrf(mkReq({ 'x-requested-with': 'portfolio-admin', origin: 'https://ais-dev.run.app', 'x-forwarded-host': 'ais-dev.run.app', host: 'localhost:3000' })),
  );
  assert.doesNotThrow(() => assertAdminCsrf(mkReq({}, 'GET')));

  assert.throws(
    () => assertAdminCsrf(mkReq({ origin: 'https://ais-dev.run.app', host: 'ais-dev.run.app' })),
    /Forbidden/,
  );
  assert.throws(
    () => assertAdminCsrf(mkReq({ 'x-requested-with': 'portfolio-admin', origin: 'https://evil.example', host: 'ais-dev.run.app' })),
    /Forbidden/,
  );
});
