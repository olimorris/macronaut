import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { knownDevices, signInLimits, type users } from '../db/schema.ts';
import { sha256 } from './tokens.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const FIRST_WAIT = 30 * SECOND;
const MAX_WAIT = 15 * MINUTE;
/** Wrong guesses are forgotten after this long without another. */
const FORGET_AFTER = 24 * 60 * MINUTE;

/** Something that wrong guesses are counted against. */
export interface Limit {
	key: string;
	/** This many wrong guesses starts the first wait. Each one after it doubles the wait. */
	allowed: number;
	/** Taking back a guess also restores when the last one was, so it doesn't delay forgetting them. */
	restoresTime?: boolean;
}

/**
 * Takes the name as it was typed, whether or not there's such an account. So a username and an email
 * count separately. If they shared a count, a wait on one after guessing at the other would show that
 * both belong to one account.
 */
export const accountLimit = (loginKey: string): Limit => ({
	key: sha256(`account:${loginKey}`),
	allowed: 5
});

/** Higher than the others, because a household can share one address. */
export const addressLimit = (address: string): Limit => ({
	key: sha256(`address:${address}`),
	allowed: 20
});

export const deviceLimit = (deviceId: string, userId: number): Limit => ({
	key: sha256(`device:${deviceId}:${userId}`),
	allowed: 5
});

/** Counts codes apart from passwords, so that a right password doesn't clear wrong codes. */
export const forCodes = (limit: Limit): Limit => ({ ...limit, key: sha256(`code:${limit.key}`) });

/**
 * Counts attempts at `/api/weight` apart from sign-in, so that neither makes the other wait. A scale
 * can send every day, so a right code doesn't restart the time until earlier wrong ones are forgotten.
 */
export const forWeightCodes = (limit: Limit): Limit => ({
	...limit,
	key: sha256(`weight:${limit.key}`),
	restoresTime: true
});

/** The account's limit on codes, which is one count whichever name the person signed in with. */
export const accountCodeLimit = (userId: number) => forCodes(accountLimit(String(userId)));

export interface Guess {
	/** The guess was wrong unless one of these is called. Clears the count. */
	clear(limit: Limit): void;
	/** Takes back this guess, and leaves the earlier ones. */
	takeBack(limit: Limit): void;
}

/**
 * Asks to make one guess at a password or code. Returns how long to wait in milliseconds, or the guess.
 *
 * It counts as wrong from the start. Checking a password takes a moment, and guesses sent all at once
 * would otherwise get in before the first was counted.
 */
export function startGuess(db: Db, limits: Limit[]): { wait: number } | Guess {
	const now = Date.now();
	return db.transaction(
		() => {
			db.delete(signInLimits)
				.where(lte(signInLimits.lastGuessAt, new Date(now - FORGET_AFTER)))
				.run();

			const rows = limits.map(({ key }) =>
				db.select().from(signInLimits).where(eq(signInLimits.key, key)).get()
			);
			const wait = Math.max(...rows.map((row) => (row?.waitUntil?.getTime() ?? 0) - now));
			if (wait > 0) return { wait };

			const waits = new Map<string, Date | null>();
			limits.forEach(({ key, allowed }, i) => {
				const wrongGuesses = (rows[i]?.wrongGuesses ?? 0) + 1;
				const waitUntil =
					wrongGuesses < allowed
						? null
						: new Date(now + Math.min(FIRST_WAIT * 2 ** (wrongGuesses - allowed), MAX_WAIT));
				const counted = { wrongGuesses, waitUntil, lastGuessAt: new Date(now) };
				waits.set(key, waitUntil);
				db.insert(signInLimits)
					.values({ key, ...counted })
					.onConflictDoUpdate({ target: signInLimits.key, set: counted })
					.run();
			});

			return {
				clear: ({ key }) => clearKeys(db, [key]),
				takeBack({ key, restoresTime }) {
					db.update(signInLimits)
						.set({ wrongGuesses: sql`${signInLimits.wrongGuesses} - 1` })
						.where(eq(signInLimits.key, key))
						.run();
					// Ends the wait only if this guess started it.
					const waitUntil = waits.get(key);
					if (waitUntil) {
						db.update(signInLimits)
							.set({ waitUntil: null })
							.where(and(eq(signInLimits.key, key), eq(signInLimits.waitUntil, waitUntil)))
							.run();
					}
					const lastGuessAt = rows[limits.findIndex((limit) => limit.key === key)]?.lastGuessAt;
					if (restoresTime && lastGuessAt) {
						// Only if there's been no guess since this one.
						db.update(signInLimits)
							.set({ lastGuessAt })
							.where(and(eq(signInLimits.key, key), eq(signInLimits.lastGuessAt, new Date(now))))
							.run();
					}
				}
			};
		},
		{ behavior: 'immediate' }
	);
}

/** Forgets the wrong passwords for an account, including those from its known devices. */
export function clearAccountLimits(db: Db, user: typeof users.$inferSelect) {
	const names = user.email === null ? [user.usernameKey] : [user.usernameKey, user.email];
	clearLimits(db, [...names.map(accountLimit), ...deviceLimits(db, user.id)]);
}

/** Forgets the wrong codes for an account, including those from its known devices. */
export function clearCodeLimits(db: Db, userId: number) {
	clearLimits(db, [accountCodeLimit(userId), ...deviceLimits(db, userId).map(forCodes)]);
}

/** How to tell someone about a wait, given in milliseconds. */
export function waitMessage(wait: number) {
	const seconds = Math.ceil(wait / 1000);
	const [count, unit] = seconds < 60 ? [seconds, 'second'] : [Math.ceil(seconds / 60), 'minute'];
	return `Too many wrong guesses. Try again in ${count} ${unit}${count === 1 ? '' : 's'}.`;
}

const deviceLimits = (db: Db, userId: number) =>
	db
		.select({ id: knownDevices.tokenHash })
		.from(knownDevices)
		.where(eq(knownDevices.userId, userId))
		.all()
		.map(({ id }) => deviceLimit(id, userId));

const clearLimits = (db: Db, limits: Limit[]) =>
	clearKeys(
		db,
		limits.map(({ key }) => key)
	);

const clearKeys = (db: Db, keys: string[]) => {
	db.delete(signInLimits).where(inArray(signInLimits.key, keys)).run();
};
