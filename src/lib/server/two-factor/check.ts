import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { startVisitorGuess, type Visitor } from '../auth/guesses.ts';
import { accountCodeLimit, forCodes } from '../auth/limits.ts';
import { hashTypedCode } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { authenticators, recoveryCodes } from '../db/schema.ts';
import { matchingPeriod } from './authenticator.ts';
import { hasTwoFactor } from './store.ts';

/** `wrong` includes a code that's been used. `wait` is in milliseconds. */
export type CodeResult = { accepted: true } | { wrong: true } | { wait: number };

/**
 * Checks an authenticator code or recovery code for someone with 2FA on, and uses it up. This is
 * the one check for every place that asks for a code. It counts wrong codes and needs only who the
 * person is and the request they sent, so it works away from the sign-in page.
 */
export const checkCode = (db: Db, visitor: Visitor, userId: number, code: string): CodeResult =>
	countGuess(
		db,
		visitor,
		userId,
		() =>
			hasTwoFactor(db, userId) &&
			(useAuthenticatorCode(db, userId, code) || useRecoveryCode(db, userId, code))
	);

/** Checks the first code from an app that's being set up. Recovery codes don't exist yet. */
export const checkSetupCode = (
	db: Db,
	visitor: Visitor,
	userId: number,
	code: string
): CodeResult => countGuess(db, visitor, userId, () => useAuthenticatorCode(db, userId, code));

function countGuess(db: Db, visitor: Visitor, userId: number, isRight: () => boolean): CodeResult {
	const guess = startVisitorGuess(db, visitor, userId, accountCodeLimit(userId), forCodes);
	if ('wait' in guess) return guess;
	if (!isRight()) return { wrong: true };
	guess.right();
	return { accepted: true };
}

function useAuthenticatorCode(db: Db, userId: number, code: string): boolean {
	const app = db.select().from(authenticators).where(eq(authenticators.userId, userId)).get();
	const period = app && matchingPeriod(app.key, code, app.lastPeriod);
	if (period === undefined) return false;

	// The database decides who's first, so only one of two requests with the same code gets through.
	const { changes } = db
		.update(authenticators)
		.set({ lastPeriod: period })
		.where(
			and(
				eq(authenticators.userId, userId),
				eq(authenticators.key, app!.key),
				or(isNull(authenticators.lastPeriod), lt(authenticators.lastPeriod, period))
			)
		)
		.run();
	return changes === 1;
}

function useRecoveryCode(db: Db, userId: number, code: string): boolean {
	const { changes } = db
		.delete(recoveryCodes)
		.where(and(eq(recoveryCodes.userId, userId), eq(recoveryCodes.codeHash, hashTypedCode(code))))
		.run();
	return changes === 1;
}
