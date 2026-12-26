import { createHash, randomBytes } from 'node:crypto';

/** A random token with 256 bits, for a cookie or an invite link. */
export const newToken = () => randomBytes(32).toString('base64url');

/** For random tokens and lookup keys. Passwords need the slow hash in `passwords.ts` instead. */
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
