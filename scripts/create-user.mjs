import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { emailAddress, derivePassword } from '../src/password.ts';

const [, , target, address, ...extra] = process.argv;
const email = emailAddress.safeParse(address);
if (
  !['--local', '--remote'].includes(target) ||
  !email.success ||
  extra.length ||
  !process.stdout.isTTY
) {
  console.error(
    'Run in a private terminal: node scripts/create-user.mjs --local|--remote email@example.com',
  );
  process.exit(1);
}

const password = randomBytes(24).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = Buffer.from(await derivePassword(password, salt)).toString('base64');
const sql = `INSERT INTO users (email, password_salt, password_hash)
  VALUES ('${email.data.replaceAll("'", "''")}', '${salt}', '${hash}')`;
const result = spawnSync(
  'node_modules/.bin/wrangler',
  ['d1', 'execute', 'invoicer', target, '--command', sql],
  { stdio: 'inherit' },
);
if (result.status !== 0) process.exit(1);
console.log('Save this password in your password manager:', password);
