/**
 * Entries added by a call that may be sent twice, such as an AI's. The caller's ID can be one that
 * someone else has used, and a call can add several entries, so it isn't an entry's ID itself. Each
 * entry's ID is worked out from the person, the call and its place in the call. See ADR 0015.
 */
import { createHash } from 'node:crypto';
import { and, asc, between, eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { logEntries } from '../db/schema.ts';
import type { LogEntry } from './entries.ts';

/** The ID for the entry at this place in a call, from 0. It's a UUID, and always the same one. */
export function callEntryId(userId: number, callId: string, place: number): string {
	const hash = createHash('sha256')
		.update(JSON.stringify([userId, callId]))
		.digest('hex');
	// The 8s mark a UUID made in a way of our own. The last part is the only one that differs
	// between a call's entries, so they can be found together.
	const start = [hash.slice(0, 8), hash.slice(8, 12), `8${hash.slice(12, 15)}`];
	return [...start, `8${hash.slice(15, 18)}`, place.toString(16).padStart(12, '0')].join('-');
}

/** What a person's log still has from a call, in the order it was added. */
export const entriesFromCall = (db: Db, userId: number, callId: string): LogEntry[] =>
	db
		.select()
		.from(logEntries)
		.where(
			and(
				eq(logEntries.userId, userId),
				between(
					logEntries.id,
					callEntryId(userId, callId, 0),
					callEntryId(userId, callId, 0xffffffffffff)
				)
			)
		)
		.orderBy(asc(logEntries.id))
		.all();
