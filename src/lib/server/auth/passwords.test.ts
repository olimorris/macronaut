import { argon2, argon2Sync } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { hashPassword, passwordProblem, verifyPassword } from './passwords.ts';

// The real thing, but it can say what it was asked to do.
vi.mock(import('node:crypto'), async (original) => {
	const crypto = await original();
	return { ...crypto, argon2: vi.fn(crypto.argon2) as unknown as typeof crypto.argon2 };
});

test('a hash is Argon2id with its parameters, and differs each time', async () => {
	const [first, second] = await Promise.all([hashPassword('same'), hashPassword('same')]);

	expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
	expect(first).not.toBe(second);
});

test("verifies a hash using the hash's own parameters", async () => {
	const hash = argon2Sync('argon2id', {
		message: 'password',
		nonce: 'somesalt',
		parallelism: 1,
		tagLength: 32,
		memory: 64,
		passes: 1
	});
	const encode = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');
	const stored = `$argon2id$v=19$m=64,t=1,p=1$${encode(Buffer.from('somesalt'))}$${encode(hash)}`;

	expect(await verifyPassword('password', stored)).toBe(true);
	expect(await verifyPassword('Password', stored)).toBe(false);
});

test('every character of a long password counts', async () => {
	const long = 'pass word 🍎 '.repeat(80);

	expect(passwordProblem(long)).toBeUndefined();
	expect(await verifyPassword(long, await hashPassword(long))).toBe(true);
	expect(await verifyPassword(long.slice(0, -1), await hashPassword(long))).toBe(false);
});

test.each([
	['14 letters', false, 'a'.repeat(14)],
	['15 letters', true, 'a'.repeat(15)],
	['14 emoji', false, '🍎'.repeat(14)],
	['15 spaces', true, ' '.repeat(15)],
	['1,001 letters', false, 'a'.repeat(1001)]
])('a new password can be %s: %s', (_, allowed, password) => {
	expect(passwordProblem(password) === undefined).toBe(allowed);
});

test('checking a password for an account that does not exist does the same work', async () => {
	const stored = await hashPassword('a real password');
	const workOf = async (hash: string | undefined) => {
		vi.mocked(argon2).mockClear();
		expect(await verifyPassword('wrong', hash)).toBe(false);
		return vi
			.mocked(argon2)
			.mock.calls.map(([algorithm, { memory, passes, parallelism, tagLength }]) => ({
				algorithm,
				cost: [memory, passes, parallelism, tagLength]
			}));
	};

	const work = await workOf(stored);

	expect(work).toHaveLength(1);
	expect(await workOf(undefined)).toEqual(work);
});
