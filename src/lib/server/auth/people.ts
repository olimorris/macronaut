import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { clearAccountLimits, clearCodeLimits } from './limits.ts';

/** What the admin sees about a person. */
const person = {
	id: users.id,
	username: users.username,
	role: users.role,
	createdAt: users.createdAt
};

/** Everyone with an account, oldest first. */
export const listPeople = (db: Db) =>
	db.select(person).from(users).orderBy(asc(users.createdAt), asc(users.id)).all();

export const findPerson = (db: Db, id: number) =>
	db.select(person).from(users).where(eq(users.id, id)).get();

/**
 * Deletes someone's account and everything that's only theirs, or nothing if any of it fails.
 *
 * The foreign keys in `schema.ts` do the work: rows with a `userId` go with the account, and foods
 * the person created stay without a creator.
 */
export function removePerson(db: Db, adminId: number, id: number): 'removed' | 'missing' | 'self' {
	if (id === adminId) return 'self';
	return db.transaction(
		() => {
			const user = db.select().from(users).where(eq(users.id, id)).get();
			if (!user) return 'missing';
			// These are found through the person's devices, so they have to go first.
			clearAccountLimits(db, user);
			clearCodeLimits(db, id);
			db.delete(users).where(eq(users.id, id)).run();
			return 'removed';
		},
		{ behavior: 'immediate' }
	);
}
