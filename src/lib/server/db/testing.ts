import type { Db } from './index.ts';
import { users } from './schema.ts';

/** Adds someone to own test data, and returns their ID. They can't sign in. */
export function addUser(db: Db): number {
	const username = crypto.randomUUID();
	return db
		.insert(users)
		.values({ username, usernameKey: username, role: 'member', passwordHash: '' })
		.returning()
		.get().id;
}
