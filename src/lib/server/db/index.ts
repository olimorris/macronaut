import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.ts';

export type Db = ReturnType<typeof openDatabase>;

let db: Db | undefined;

/** The app's database. The first call, made at startup, opens and migrates it. */
export function getDb(): Db {
	return (db ??= openDatabase(process.env.DATABASE_PATH));
}

/**
 * Opens the database file, creating it if it's missing, and applies any migrations it hasn't had.
 * `migrationsFolder` is relative to the folder the app is started from.
 */
export function openDatabase(path: string | undefined, migrationsFolder = 'drizzle') {
	// SQLite takes an empty path to mean a temporary database, which would lose people's data.
	if (!path) {
		throw new Error('DATABASE_PATH is not set. Set it to the path of the SQLite database file.');
	}

	let client: Database.Database | undefined;
	try {
		client = new Database(path);
		const db = drizzle(client, { schema });

		// Some migrations rebuild a table by dropping the old one. With foreign keys on, that would
		// delete or unlink the rows pointing at it. The migrations' own `PRAGMA foreign_keys=OFF` does
		// nothing, because Drizzle runs them in a transaction.
		client.pragma('foreign_keys = OFF');
		migrate(db, { migrationsFolder });
		const broken = client.pragma('foreign_key_check') as unknown[];
		if (broken.length > 0) {
			throw new Error(`${broken.length} rows point at a row that doesn't exist`);
		}
		client.pragma('foreign_keys = ON');

		return db;
	} catch (cause) {
		client?.close();
		throw new Error(`Couldn't open and migrate the database at ${path}: ${rootMessage(cause)}`, {
			cause
		});
	}
}

/** Drizzle's own message is the whole failed query. What went wrong is in the error it wraps. */
function rootMessage(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	return error.cause ? rootMessage(error.cause) : error.message;
}
