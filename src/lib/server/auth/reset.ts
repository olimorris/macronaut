import { and, eq, ne } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { endAllKeys } from '../keys/keys.ts';
import { endAllWeightCodes } from '../keys/weight-codes.ts';
import { removeAllAddedApps } from '../oauth/added-apps.ts';
import { endAllConnections } from '../oauth/connections.ts';
import { pendingSignIns, sessions, users } from '../db/schema.ts';
import type { User } from './accounts.ts';
import { clearAccountLimits } from './limits.ts';
import { hashPassword } from './passwords.ts';

/**
 * Sets a new password, signs the person out everywhere, ends their connections, keys and weight codes,
 * removes the apps they added, and forgets the account's wrong passwords.
 */
export async function resetPassword(db: Db, user: User, password: string) {
	db.transaction(await preparePassword(db, user, password), { behavior: 'immediate' });
}

/**
 * Hashes a new password, and returns the change that sets it, to run inside a transaction. Every way
 * to set a password goes through this, so that the same things end (ADR 0017).
 *
 * `keptSession` is the hash of a session that stays, for someone changing their own.
 */
export async function preparePassword(db: Db, user: User, password: string, keptSession?: string) {
	const passwordHash = await hashPassword(password);
	return () => {
		db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
		const ofUser = eq(sessions.userId, user.id);
		db.delete(sessions)
			.where(keptSession ? and(ofUser, ne(sessions.tokenHash, keptSession)) : ofUser)
			.run();
		// Someone who got past the old password mustn't carry on to the code.
		db.delete(pendingSignIns).where(eq(pendingSignIns.userId, user.id)).run();
		endAllConnections(db, user.id);
		removeAllAddedApps(db, user.id);
		endAllKeys(db, user.id);
		endAllWeightCodes(db, user.id);
		clearAccountLimits(db, user);
	};
}
