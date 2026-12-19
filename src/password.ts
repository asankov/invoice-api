import { z } from 'zod';

export const emailAddress = z.string().trim().max(254).toLowerCase().pipe(z.email());

export async function derivePassword(password: string, salt: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: encoder.encode(salt) },
    key,
    256,
  );
}
