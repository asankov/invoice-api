import { Hono, type Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { derivePassword, emailAddress } from './password';
import { loginPage } from './login';

const cookieName = '__Host-ledger';
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'Lax', path: '/' } as const;
const lifetime = 8 * 60 * 60;
const credentials = z.object({ email: emailAddress, password: z.string().min(1).max(256) });
const encode = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
async function digest(value: string) {
  return encode(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

// Reserve attempts atomically before doing expensive password work.
async function reserve(db: D1Database, key: string, limit: number) {
  const row = await db
    .prepare(
      `INSERT INTO login_attempts VALUES (?, 1, unixepoch()+900)
    ON CONFLICT(key) DO UPDATE SET attempts = attempts + 1
    WHERE attempts < ? RETURNING attempts`,
    )
    .bind(key, limit)
    .first();
  return !!row;
}

export const auth = new Hono<{ Bindings: Env }>();
auth.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  const url = new URL(c.req.url);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    return c.json({ error: 'HTTPS required' }, 403);
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.header('Origin') !== url.origin) {
    return c.json({ error: 'Same-origin request required' }, 403);
  }
  await next();
});

auth.use('/login/*', async (c, next) => {
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  await next();
});
auth.get('/login', (c) => c.html(loginPage()));
auth.post('/login', bodyLimit({ maxSize: 4096 }), async (c) => {
  const type = c.req.header('Content-Type')?.split(';')[0]?.trim();
  const json = type === 'application/json';
  if (!json && type !== 'application/x-www-form-urlencoded') {
    return c.json({ error: 'Unsupported content type' }, 415);
  }
  const fail = (error: string, status: 400 | 401 | 429) =>
    json ? c.json({ error }, status) : c.html(loginPage(error), status);
  const input = credentials.safeParse(
    await (json ? c.req.json() : c.req.parseBody()).catch(() => null),
  );
  if (!input.success) {
    return fail('Enter a valid email and password.', 400);
  }
  const { email, password } = input.data;
  const db = c.env.invoicer;
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  await db.prepare('DELETE FROM login_attempts WHERE expires_at <= unixepoch()').run();
  if (
    !(await reserve(db, 'ip:' + (await digest(ip)), 50)) ||
    !(await reserve(db, 'email:' + (await digest(email)), 10))
  ) {
    return fail('Too many sign-in attempts. Try again in 15 minutes.', 429);
  }

  const user = await db
    .prepare('SELECT id,password_salt,password_hash FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; password_salt: string; password_hash: string }>();
  // Perform the same derivation and comparison for unknown addresses.
  const actual = await derivePassword(password, user?.password_salt ?? '0'.repeat(32));
  const expected = user
    ? Uint8Array.from(atob(user.password_hash), (ch) => ch.charCodeAt(0))
    : new Uint8Array(32);
  if (!crypto.subtle.timingSafeEqual(actual, expected) || !user) {
    return fail('Invalid email or password.', 401);
  }

  return startSession(c, user.id, json);
});

// Only this path sits behind Cloudflare Access. Never trust identity headers.
auth.get('/login/cloudflare', async (c) => {
  const access = (c.executionCtx as ExecutionContext).access;
  const audience = c.env.CLOUDFLARE_ACCESS_AUD;
  if (!audience || access?.aud !== audience) {
    return c.html(loginPage('Cloudflare login is unavailable. Try email login.'), 403);
  }
  const email = emailAddress.safeParse((await access.getIdentity())?.email);
  const user =
    email.success &&
    (await c.env.invoicer
      .prepare('SELECT id FROM users WHERE email = ?')
      .bind(email.data)
      .first<{ id: string }>());
  if (!user) {
    return c.html(loginPage('Cloudflare login failed. Contact your workspace administrator.'), 403);
  }
  return startSession(c, user.id, false);
});

async function startSession(c: Context<{ Bindings: Env }>, userId: string, json: boolean) {
  const db = c.env.invoicer;
  const token = encode(crypto.getRandomValues(new Uint8Array(32)).buffer);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= unixepoch()'),
    db
      .prepare('INSERT INTO sessions VALUES (?, ?, unixepoch()+?)')
      .bind(await digest(token), userId, lifetime),
  ]);
  setCookie(c, cookieName, token, { ...cookieOptions, maxAge: lifetime });
  return json ? c.body(null, 204) : c.redirect('/', 303);
}

auth.use('*', async (c, next) => {
  const token = getCookie(c, cookieName);
  const hash = token && token.length === 44 ? await digest(token) : null;
  const db = c.env.invoicer;
  if (c.req.path === '/logout' && c.req.method === 'POST') {
    if (hash) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
    }
    setCookie(c, cookieName, '', { ...cookieOptions, maxAge: 0 });
    return c.redirect('/login', 303);
  }
  if (
    !hash ||
    !(await db
      .prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > unixepoch()')
      .bind(hash)
      .first())
  ) {
    if (
      c.req.method === 'GET' &&
      (c.req.path === '/' || c.req.header('Accept')?.includes('text/html')) &&
      !c.req.path.startsWith('/api/')
    ) {
      return c.redirect('/login', 303);
    }
    return c.json({ error: 'Sign in required' }, 401);
  }
  await next();
});
