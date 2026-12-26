import { and, count, eq, isNotNull } from 'drizzle-orm';
import { clearCodeLimits } from '../auth/limits.ts';
import { hashTypedCode, newTypedCode } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { authenticators, pendingSignIns, recoveryCodes } from '../db/schema.ts';

// The reset command runs this file with plain Node, so nothing here can import `$app/...`.

const RECOVERY_CODES = 10;

/** Whether someone is asked for a code when they sign in. */
export const hasTwoFactor = (db: Db, userId: number) =>
	db
		.select({ userId: authenticators.userId })
		.from(authenticators)
		.where(and(eq(authenticators.userId, userId), isNotNull(authenticators.enabledAt)))
		.get() !== undefined;

/**
 * Turns 2FA off and deletes the person's key and recovery codes. It checks nothing, so ask for a
 * password and code first. Only the reset command doesn't. Returns whether 2FA was on.
 */
export function removeTwoFactor(db: Db, userId: number): boolean {
	return db.transaction(
		() => {
			const wasOn = hasTwoFactor(db, userId);
			db.delete(authenticators).where(eq(authenticators.userId, userId)).run();
			db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId)).run();
			// There's no code left to give, so anyone part way through starts again with a password.
			db.delete(pendingSignIns).where(eq(pendingSignIns.userId, userId)).run();
			clearCodeLimits(db, userId);
			return wasOn;
		},
		{ behavior: 'immediate' }
	);
}

/** Swaps a person's recovery codes for new ones. Only their hashes are kept, so show them now. */
export function replaceRecoveryCodes(db: Db, userId: number): string[] {
	// 16 characters of 5 bits each, so 80 bits. That's too many to guess from a fast hash.
	const codes = Array.from({ length: RECOVERY_CODES }, () => newTypedCode(4, 4));
	db.transaction(() => {
		db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId)).run();
		db.insert(recoveryCodes)
			.values(codes.map((code) => ({ userId, codeHash: hashTypedCode(code) })))
			.run();
	});
	return codes;
}

export const recoveryCodesLeft = (db: Db, userId: number) =>
	db.select({ left: count() }).from(recoveryCodes).where(eq(recoveryCodes.userId, userId)).get()!
		.left;
