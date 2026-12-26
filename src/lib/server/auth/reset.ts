import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { endAllKeys } from '../keys/keys.ts';
import { endAllWeightCodes } from '../keys/weight-codes.ts';
import { endAllConnections } from '../oauth/connections.ts';
import { pendingSignIns, sessions, users } from '../db/schema.ts';
import type { User } from './accounts.ts';
import { clearAccountLimits } from './limits.ts';
import { hashPassword } from './passwords.ts';

/**
 * Sets a new password, signs the person out everywhere, ends their connections, keys and weight codes,
 * and forgets the account's wrong passwords.
 */
export async function resetPassword(db: Db, user: User, password: string) {
	const passwordHash = await hashPassword(password);
	db.transaction(
		() => {
			db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
			db.delete(sessions).where(eq(sessions.userId, user.id)).run();
			// Someone who got past the old password mustn't carry on to the code.
			db.delete(pendingSignIns).where(eq(pendingSignIns.userId, user.id)).run();
			endAllConnections(db, user.id);
			endAllKeys(db, user.id);
			endAllWeightCodes(db, user.id);
			clearAccountLimits(db, user);
		},
		{ behavior: 'immediate' }
	);
}
