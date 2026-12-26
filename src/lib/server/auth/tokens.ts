import { createHash, randomBytes } from 'node:crypto';

/** A random token with 256 bits, for a cookie or an invite link. */
export const newToken = () => randomBytes(32).toString('base64url');

/** Leaves out I, L, O and U, which are easy to misread. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A random code for a person to type, such as `5AE1-6F3B`. Each character is 5 bits. */
export function newTypedCode(groups: number, groupLength: number) {
	const code = Array.from(randomBytes(groups * groupLength), (byte) => LETTERS[byte % 32]);
	return Array.from({ length: groups }, (_, i) =>
		code.slice(i * groupLength, (i + 1) * groupLength).join('')
	).join('-');
}

/** The hash of a typed code. Case, spaces and dashes don't matter. */
export const hashTypedCode = (code: string) => sha256(code.toUpperCase().replace(/[\s-]/g, ''));

/** For random tokens and lookup keys. Passwords need the slow hash in `passwords.ts` instead. */
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
