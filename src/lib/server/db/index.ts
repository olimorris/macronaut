import Database from 'better-sqlite3';
import { DrizzleError, DrizzleQueryError } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { backupsFolder, createBackup } from '../backup/index.ts';
import * as schema from './schema.ts';

export type Db = ReturnType<typeof openDatabase>;

/** Where Drizzle records the migrations a database has had. */
const MIGRATIONS_TABLE = '__drizzle_migrations';

let db: Db | undefined;

/** The app's database. The first call, made at startup, opens and migrates it. */
export function getDb(): Db {
	return (db ??= openDatabase(process.env.DATABASE_PATH));
}

/**
 * Opens the database file, creating it if it's missing, and applies any migrations it hasn't had.
 * If the database already has data, it's backed up first, and no migration runs unless that works.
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

		if (hasTables(client) && hasPendingMigrations(client, migrationsFolder)) {
			backUpBeforeUpgrade(client, backupsFolder(path));
		}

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

/** False for a new database, which has nothing to back up. */
function hasTables(client: Database.Database) {
	return tableNames(client).some((name) => name !== MIGRATIONS_TABLE);
}

/** Drizzle's own rule: it runs the migrations that are newer than the last one the database had. */
function hasPendingMigrations(client: Database.Database, migrationsFolder: string) {
	const last = tableNames(client).includes(MIGRATIONS_TABLE)
		? (client.prepare(`SELECT max(created_at) FROM ${MIGRATIONS_TABLE}`).pluck().get() as
				number | null)
		: null;
	return readMigrationFiles({ migrationsFolder }).some(
		({ folderMillis }) => last === null || folderMillis > Number(last)
	);
}

function tableNames(client: Database.Database) {
	return client
		.prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
		.pluck()
		.all() as string[];
}

function backUpBeforeUpgrade(client: Database.Database, folder: string) {
	try {
		console.log(`Pre-upgrade backup saved to ${createBackup(client, folder, 'pre-upgrade')}`);
	} catch (cause) {
		throw new Error(
			`the pre-upgrade backup to ${folder} failed, so the upgrade didn't run. ${rootMessage(cause)}`,
			{ cause }
		);
	}
}

/** Drizzle's own message is the whole failed query. What went wrong is in the error it wraps. */
function rootMessage(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	const isDrizzles = error instanceof DrizzleError || error instanceof DrizzleQueryError;
	return isDrizzles && error.cause ? rootMessage(error.cause) : error.message;
}
