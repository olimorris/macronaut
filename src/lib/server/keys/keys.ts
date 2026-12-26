/**
 * Keys: fixed tokens a person makes for tools that can't sign in with OAuth, such as Codex. Each
 * opens only `/mcp`, and the database has only its hash. They last until they're ended.
 */
import { and, desc, eq } from 'drizzle-orm';
import { newToken, sha256 } from '../auth/tokens.ts';
import type { Db } from '../db/index.ts';
import { keys } from '../db/schema.ts';
import { READ_LOG } from '../oauth/scopes.ts';

// The reset command runs this file with plain Node, so nothing here can import `$app/...`.

const MINUTE = 60 * 1000;

/** Marks a key as Macronaut's, for people and for tools that look for leaked secrets. */
const PREFIX = 'macronaut_';

export const MAX_NAME_LENGTH = 50;

/** What a key can be allowed to do. A new scope isn't offered until it's added here. */
export const KEY_SCOPES: readonly string[] = [READ_LOG];

export type Key = typeof keys.$inferSelect;

/** Makes a key. It checks nothing, so ask for proof first. Show `token` now: it isn't stored. */
export function createKey(db: Db, made: Pick<Key, 'userId' | 'name' | 'scope'>) {
	const token = PREFIX + newToken();
	const { id } = db
		.insert(keys)
		.values({ ...made, tokenHash: sha256(token) })
		.returning()
		.get();
	return { id, token };
}

/** A person's keys, newest first. */
export const listKeys = (db: Db, userId: number) =>
	db
		.select({
			id: keys.id,
			name: keys.name,
			scope: keys.scope,
			createdAt: keys.createdAt,
			lastUsedAt: keys.lastUsedAt
		})
		.from(keys)
		.where(eq(keys.userId, userId))
		.orderBy(desc(keys.createdAt))
		.all();

/** Ends one of a person's own keys. False if they have no such key. */
export const endOwnKey = (db: Db, userId: number, id: string): boolean =>
	db
		.delete(keys)
		.where(and(eq(keys.id, id), eq(keys.userId, userId)))
		.run().changes === 1;

/** Ends every key a person has. */
export function endAllKeys(db: Db, userId: number) {
	db.delete(keys).where(eq(keys.userId, userId)).run();
}

/** The key with this token, or undefined if there isn't one. Counts as using it. */
export function openWithKey(db: Db, token: string): Key | undefined {
	if (!token.startsWith(PREFIX)) return;
	const key = db
		.select()
		.from(keys)
		.where(eq(keys.tokenHash, sha256(token)))
		.get();
	if (!key) return;

	// One write a minute is enough to say when it was used, and saves one on every request.
	const now = Date.now();
	if (!key.lastUsedAt || now - key.lastUsedAt.getTime() >= MINUTE) {
		db.update(keys)
			.set({ lastUsedAt: new Date(now) })
			.where(eq(keys.id, key.id))
			.run();
	}
	return key;
}

/** Takes keys out of a message that's going in the log. */
export const withoutKeys = (message: string) =>
	message.replace(new RegExp(`${PREFIX}[\\w-]+`, 'g'), '[key]');
