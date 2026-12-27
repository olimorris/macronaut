/** Deleting an entry so that the page can put it back. See ADR 0033. */
import type { Db } from '../db/index.ts';
import { undoTokens } from '../undo.ts';
import { entriesForDay, findEntry, removeEntry, restoreEntry, type LogEntry } from './entries.ts';

/** An entry, and the IDs in its meal, in order, from when it was there. */
type Deleted = LogEntry & { order: string[] };

const tokens = undoTokens<Deleted>();

/** Deletes an entry. Returns what puts it back, or undefined if the person has no such entry. */
export function deleteEntry(db: Db, userId: number, id: string): string | undefined {
	return db.transaction(
		() => {
			const entry = findEntry(db, userId, id);
			if (!entry) return;
			const order = entriesForDay(db, userId, entry.day)
				.filter(({ meal }) => meal === entry.meal)
				.map(({ id }) => id);
			removeEntry(db, userId, id);
			return tokens.make({ ...entry, order });
		},
		{ behavior: 'immediate' }
	);
}

/** Puts a deleted entry back. Returns false if this isn't a token the person was given. */
export function undoDelete(db: Db, userId: number, token: string): boolean {
	const deleted = tokens.read(token, userId);
	if (!deleted) return false;
	const { order, ...entry } = deleted;
	return restoreEntry(db, entry, order);
}
