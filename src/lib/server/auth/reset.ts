import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { sessions, users } from '../db/schema.ts';
import type { User } from './accounts.ts';
import { clearAccountLimits } from './limits.ts';
import { hashPassword } from './passwords.ts';

/** Sets a new password, signs the person out everywhere and clears the account's wrong guesses. */
export async function resetPassword(db: Db, user: User, password: string) {
	const passwordHash = await hashPassword(password);
	db.transaction(
		() => {
			db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
			db.delete(sessions).where(eq(sessions.userId, user.id)).run();
			clearAccountLimits(db, user);
		},
		{ behavior: 'immediate' }
	);
}
