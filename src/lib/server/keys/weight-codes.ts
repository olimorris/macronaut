/**
 * Weight codes: secrets a person makes so that a scale's service, such as IFTTT, can send weights to
 * `/api/weight`. A code can only add weights. They're apart from the keys in `keys.ts`, so neither
 * opens what the other does. They last until they're ended. See ADRs 0031 and
 * 0051.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import { loginKey } from '../auth/accounts.ts';
import { newToken, sha256 } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { users, weightCodes } from '../db/schema.ts';
import { PREFIX } from './keys.ts';

// The reset command runs this file with plain Node, so nothing here can import `$app/...`.

/** Makes a code. It checks nothing, so ask for proof first. Show `token` now: it isn't stored. */
export function createWeightCode(db: Db, userId: number, name: string) {
	const token = `${PREFIX}weight_${newToken()}`;
	const usernameKey = sql`(select ${users.usernameKey} from ${users} where ${users.id} = ${userId})`;
	const { id } = db
		.insert(weightCodes)
		.values({ userId, name, tokenHash: sha256(token), usernameKey })
		.returning()
		.get();
	return { id, token };
}

/** A person's weight codes, newest first. */
export const listWeightCodes = (db: Db, userId: number) =>
	db
		.select({
			id: weightCodes.id,
			name: weightCodes.name,
			createdAt: weightCodes.createdAt,
			lastUsedAt: weightCodes.lastUsedAt
		})
		.from(weightCodes)
		.where(eq(weightCodes.userId, userId))
		.orderBy(desc(weightCodes.createdAt))
		.all();

/** Ends one of a person's own codes. False if they have no such code. */
export const endOwnWeightCode = (db: Db, userId: number, id: string): boolean =>
	db
		.delete(weightCodes)
		.where(and(eq(weightCodes.id, id), eq(weightCodes.userId, userId)))
		.run().changes === 1;

/** Ends every weight code a person has. */
export function endAllWeightCodes(db: Db, userId: number) {
	db.delete(weightCodes).where(eq(weightCodes.userId, userId)).run();
}

/**
 * The ID of the code's owner, if this is their username or the one they had when they made the code.
 * An email isn't a username, so it never matches. Counts as using the code.
 */
export function openWithWeightCode(db: Db, username: string, token: string): number | undefined {
	const code = db
		.select({
			id: weightCodes.id,
			userId: users.id,
			current: users.usernameKey,
			madeWith: weightCodes.usernameKey
		})
		.from(weightCodes)
		.innerJoin(users, eq(users.id, weightCodes.userId))
		.where(eq(weightCodes.tokenHash, sha256(token)))
		.get();
	const sent = loginKey(username);
	if (!code || (sent !== code.current && sent !== code.madeWith)) return;

	db.update(weightCodes).set({ lastUsedAt: new Date() }).where(eq(weightCodes.id, code.id)).run();
	return code.userId;
}
