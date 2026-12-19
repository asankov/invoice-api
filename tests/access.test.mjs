import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { buildWorker, frontendAssets } from '../scripts/worker-bundle.mjs';
import { Miniflare, Log, LogLevel } from 'miniflare';

import { readFile } from 'node:fs/promises';
import { signedIn, account, login, origin } from './login.mjs';
let anonymous, authenticated, db, config;
before(async () => {
  const script = await buildWorker();
  config = {
    name: 'access-test',
    compatibilityDate: '2026-11-04',
    manifest: {
      mainModule: 'index.js',
      modules: { 'index.js': { type: 'esm', contents: script } },
    },
  };
  config.env = {
    CLOUDFLARE_ACCESS_AUD: { type: 'text', value: 'ledger-test' },
    invoicer: { type: 'd1', id: 'auth' },
  };
  anonymous = new Miniflare({ workers: [{ config }], log: new Log(LogLevel.ERROR) });
  db = await anonymous.getD1Database('invoicer');
  await migrate(db);
  authenticated = await signedIn(anonymous, db);
});

async function migrate(db) {
  const sql = await readFile('migrations/0005_auth.sql', 'utf8');
  await db.batch(
    sql
      .split(';')
      .filter((s) => s.trim())
      .map((s) => db.prepare(s)),
  );
}
after(async () => {
  await anonymous?.dispose();
});

test('all pages, docs, schema, assets, APIs, and unknown routes require a session', async () => {
  for (const path of [
    '/',
    '/docs',
    '/openapi.json',
    ...Object.keys(await frontendAssets()),
    '/api/dashboard',
    '/api/customers',
    '/api/products',
    '/api/invoices',
    '/api/invoices/id/pdf',
    '/api/settings',
    '/unknown',
  ]) {
    const response = await anonymous.dispatchFetch(`http://localhost${path}`, {
      redirect: 'manual',
    });
    if (path === '/') {
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/login');
      continue;
    }
    assert.equal(response.status, 401, path);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), { error: 'Sign in required' });
  }
});

test('unauthenticated writes and OPTIONS cannot reach handlers', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const response = await anonymous.dispatchFetch('http://localhost/api/products/id', {
      method,
      headers: { origin },
    });
    assert.equal(response.status, 401, method);
    await response.text();
  }
});

test('forged Access headers and cookies do not authenticate callers', async () => {
  const response = await anonymous.dispatchFetch('http://localhost/docs', {
    headers: {
      'cf-access-jwt-assertion': 'forged',
      'cf-access-authenticated-user-email': 'admin@example.com',
      cookie: 'CF_Authorization=forged',
    },
  });
  assert.equal(response.status, 401);
  await response.text();
});

test('session-authenticated requests reach docs, schema, and API handlers', async () => {
  for (const path of ['/docs', '/openapi.json']) {
    const response = await authenticated(`http://localhost${path}`);
    assert.equal(response.status, 200, path);
    await response.text();
  }
  const response = await authenticated('http://localhost/api/invoices/id/pdf');
  assert.equal(response.status, 501); // Deferred endpoint reached after authentication.
  await response.text();
});

test('Astro HTML and every generated asset are served by the guarded Worker', async () => {
  const assets = await frontendAssets();
  assert(Object.keys(assets).some((path) => path.startsWith('/_astro/') && path.endsWith('.js')));
  assert(assets['/'].content.includes('astro-island'));
  for (const [path, asset] of Object.entries(assets)) {
    const response = await authenticated(`http://localhost${path}`);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-type'), asset.contentType);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(await response.text(), asset.content);
  }
});

test('login form rotates tokens, stores only digests and revokes sessions on logout', async () => {
  const page = await anonymous.dispatchFetch(origin + '/login');
  assert.match(await page.text(), /autocomplete="current-password"/);
  const response = await anonymous.dispatchFetch(origin + '/login', {
    method: 'POST',
    redirect: 'manual',
    headers: { origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...account, email: account.email.toUpperCase() }).toString(),
  });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/');
  const header = response.headers.get('set-cookie');
  for (const flag of [
    '__Host-ledger=',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=28800',
  ]) {
    assert.ok(header.includes(flag), flag);
  }
  const cookie = header.split(';')[0];
  const token = decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1));
  const sessions = await db.prepare('SELECT token_hash FROM sessions').all();
  assert.equal(sessions.results.length, 2);
  assert.ok(sessions.results.every((row) => row.token_hash !== token));
  const check = async () =>
    (await anonymous.dispatchFetch(origin + '/docs', { headers: { cookie } })).status;
  assert.equal(await check(), 200);
  const logout = await anonymous.dispatchFetch(origin + '/logout', {
    method: 'POST',
    headers: { origin, cookie },
    redirect: 'manual',
  });
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal(await check(), 401);
});

test('rejects cross-origin and missing origin on login, logout and API writes', async () => {
  for (const path of ['/login', '/logout', '/api/customers']) {
    for (const value of ['https://other.example', 'null', '']) {
      const response = await authenticated(origin + path, {
        method: 'POST',
        headers: { origin: value },
        redirect: 'manual',
      });
      assert.equal(response.status, 403);
    }
  }
});

test('unknown user and wrong password have identical failures and repeated attempts are throttled', async () => {
  const invalid = { ...account, password: 'incorrect' };
  const unknown = await login(anonymous, { ...account, email: 'unknown@example.com' });
  const wrong = await login(anonymous, invalid);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.status, 401);
  assert.equal(wrong.headers.get('set-cookie'), null);
  assert.deepEqual(await unknown.json(), await wrong.json());
  await db.prepare("UPDATE login_attempts SET attempts=10 WHERE key LIKE 'email:%'").run();
  assert.equal((await login(anonymous)).status, 429);
  await db.prepare('UPDATE login_attempts SET expires_at=0').run();
  assert.equal((await login(anonymous)).status, 204);
});

test('expired sessions and deleted users lose access', async () => {
  await db.prepare('UPDATE sessions SET expires_at=unixepoch()').run();
  assert.equal((await authenticated(origin + '/docs')).status, 401);
  const response = await login(anonymous);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  await db.prepare('DELETE FROM users').run();
  assert.equal(
    (await anonymous.dispatchFetch(origin + '/docs', { headers: { cookie } })).status,
    401,
  );
});

test('email comes first, and forged Cloudflare credentials cannot start a session', async () => {
  const page = await anonymous.dispatchFetch(origin + '/login');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(
    await page.text(),
    /Log in by email.*href="\/login\/cloudflare".*Log in with Cloudflare/s,
  );
  const response = await anonymous.dispatchFetch(origin + '/login/cloudflare', {
    redirect: 'manual',
    headers: {
      'cf-access-authenticated-user-email': account.email,
      'cf-access-jwt-assertion': 'forged',
      cookie: 'CF_Authorization=forged',
    },
  });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);
});

for (const aud of ['ledger-test', 'different-app']) {
  test('Cloudflare Access login with audience ' + aud, async (t) => {
    const worker = new Miniflare({
      workers: [
        {
          config: {
            ...config,
            access: { dev: { aud, identity: { email: account.email.toUpperCase() } } },
          },
        },
      ],
      log: new Log(LogLevel.ERROR),
    });
    t.after(() => worker.dispose());
    const database = await worker.getD1Database('invoicer');
    await migrate(database);
    const signIn = () => worker.dispatchFetch(origin + '/login/cloudflare', { redirect: 'manual' });
    assert.equal((await signIn()).status, 403);
    await signedIn(worker, database);
    assert.equal((await worker.dispatchFetch(origin + '/docs')).status, 401);
    const response = await signIn();
    if (aud !== 'ledger-test') {
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('set-cookie'), null);
      return;
    }
    assert.equal(response.status, 303, await response.text());
    assert.equal(response.headers.get('location'), '/');
    const cookie = response.headers.get('set-cookie').split(';')[0];
    const docs = () => worker.dispatchFetch(origin + '/docs', { headers: { cookie } });
    assert.equal((await docs()).status, 200);
    await worker.dispatchFetch(origin + '/logout', {
      method: 'POST',
      redirect: 'manual',
      headers: { origin, cookie },
    });
    assert.equal((await docs()).status, 401);
  });
}
