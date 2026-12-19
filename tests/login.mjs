import { pbkdf2Sync, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

export const origin = 'http://localhost';
export const account = { email: 'test@example.com', password: 'test password with spaces' };
export async function provision(db) {
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(account.password, salt, 600000, 32, 'sha256').toString('base64');
  await db
    .prepare('INSERT INTO users(email,password_salt,password_hash) VALUES(?,?,?)')
    .bind(account.email, salt, hash)
    .run();
}

export function login(worker, data = account) {
  return worker.dispatchFetch(origin + '/login', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}
export async function signedIn(worker, db) {
  await provision(db);
  const response = await login(worker);
  assert.equal(response.status, 204, await response.text());
  const cookie = response.headers.get('set-cookie').split(';')[0];
  return (url, init = {}) =>
    worker.dispatchFetch(url, { ...init, headers: { origin, cookie, ...init.headers } });
}
