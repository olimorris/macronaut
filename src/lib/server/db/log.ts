import type { Db } from '.';
import { logEntries } from './schema';

/** Saves a log entry. If its ID is already saved, the first one is kept and this does nothing. */
export function addLogEntry(db: Db, entry: typeof logEntries.$inferInsert) {
	db.insert(logEntries).values(entry).onConflictDoNothing({ target: logEntries.id }).run();
}
