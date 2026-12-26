import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(argon2);

/** OWASP's minimum for Argon2id. Memory is in KiB. */
const COST = { memory: 19 * 1024, passes: 2, parallelism: 1 };

const MIN_LENGTH = 15;
/** Far longer than anyone needs. A longer password is refused, never cut short. */
const MAX_LENGTH = 1000;

/** What's wrong with a new password, or undefined if it's fine. */
export function passwordProblem(password: string): string | undefined {
	// Counts characters as people do, so an emoji isn't two.
	const { length } = [...password];
	if (length < MIN_LENGTH) return `Use at least ${MIN_LENGTH} characters.`;
	if (length > MAX_LENGTH) return `Use at most ${MAX_LENGTH} characters.`;
}

/** Hashes with Argon2id. The result holds the parameters and salt, in the standard PHC format. */
export async function hashPassword(password: string): Promise<string> {
	const { memory, passes, parallelism } = COST;
	const salt = randomBytes(16);
	const hash = await derive('argon2id', {
		message: toBytes(password),
		nonce: salt,
		tagLength: 32,
		...COST
	});
	return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(salt)}$${encode(hash)}`;
}

/**
 * Whether the password matches the hash. Without a hash it does the same work and returns false,
 * so that the time taken doesn't show whether an account exists.
 */
export async function verifyPassword(password: string, stored: string | undefined) {
	if (stored === undefined) {
		await hashPassword(password);
		return false;
	}

	const parts = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(stored);
	if (!parts) throw new Error('A stored password hash is not in the expected format');
	const [memory, passes, parallelism] = parts.slice(1, 4).map(Number);
	const expected = Buffer.from(parts[5], 'base64');
	const actual = await derive('argon2id', {
		message: toBytes(password),
		nonce: Buffer.from(parts[4], 'base64'),
		tagLength: expected.length,
		memory,
		passes,
		parallelism
	});
	return timingSafeEqual(actual, expected);
}

/** Keyboards can send the same accented letter as different bytes. This makes them match. */
const toBytes = (password: string) => Buffer.from(password.normalize('NFC'));

const encode = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');
