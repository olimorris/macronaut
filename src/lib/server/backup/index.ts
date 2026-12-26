import {
	closeSync,
	fsyncSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';

type Kind = 'nightly' | 'pre-upgrade';

export const NIGHTLY_KEPT = 14;

/** The folder backups go in: `BACKUPS_PATH`, or `backups` next to the database. */
export function backupsFolder(databasePath = process.env.DATABASE_PATH ?? '') {
	return process.env.BACKUPS_PATH || join(dirname(databasePath), 'backups');
}

/** When the last good backup of either kind was taken, or undefined if there isn't one. */
export function lastGoodBackup(folder = backupsFolder()): Date | undefined {
	return listBackups(folder)[0]?.takenAt;
}

/**
 * Saves a checked copy of the database and returns its path. Throws if the copy can't be made or
 * fails its check. A file only gets a backup's name once it's good.
 */
export function createBackup(client: Database.Database, folder: string, kind: Kind): string {
	const takenAt = new Date();
	const partial = join(folder, `partial-${kind}.db`);

	mkdirSync(folder, { recursive: true });
	// One is left behind if the app was killed during a backup.
	rmSync(partial, { force: true });
	try {
		// Reads from one snapshot, write-ahead log included, and writes a single file.
		client.prepare('VACUUM INTO ?').run(partial);
		checkIntegrity(partial);
		flushToDisk(partial);

		if (kind === 'pre-upgrade') {
			// Docker keeps restarting the app when an upgrade fails, and each start gets here. Nothing
			// deletes these backups, so without this they would fill the disk.
			const last = listBackups(folder, kind)[0];
			if (last && sameContents(last.path, partial)) {
				rmSync(partial);
				return last.path;
			}
		}

		const path = join(folder, `${kind}-${timestamp(takenAt)}.db`);
		renameSync(partial, path);
		return path;
	} catch (error) {
		rmSync(partial, { force: true });
		throw error;
	}
}

/** Deletes all but the newest nightly backups. */
export function pruneNightlyBackups(folder: string) {
	for (const { path } of listBackups(folder, 'nightly').slice(NIGHTLY_KEPT)) rmSync(path);
}

/** The good backups in a folder, newest first. */
function listBackups(folder: string, only?: Kind) {
	return readFolder(folder)
		.flatMap((name) => {
			const match = /^(nightly|pre-upgrade)-(\d{4}-\d\d-\d\d)T(\d\d)(\d\d)(\d\d)Z\.db$/.exec(name);
			if (!match || (only && match[1] !== only)) return [];
			const [, , day, hours, minutes, seconds] = match;
			const takenAt = new Date(`${day}T${hours}:${minutes}:${seconds}Z`);
			return [{ path: join(folder, name), takenAt }];
		})
		.sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime());
}

function readFolder(folder: string): string[] {
	try {
		return readdirSync(folder);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
}

/** UTC, to the second, without the colons that some filesystems refuse: 2026-12-26T030000Z. */
const timestamp = (date: Date) => date.toISOString().replace(/:|\.\d+/g, '');

function checkIntegrity(path: string) {
	const copy = new Database(path, { readonly: true, fileMustExist: true });
	try {
		const result = copy.pragma('integrity_check', { simple: true });
		if (result !== 'ok') throw new Error(`The copy failed its integrity check: ${result}`);
	} finally {
		copy.close();
	}
}

function flushToDisk(path: string) {
	const file = openSync(path, 'r+');
	try {
		fsyncSync(file);
	} finally {
		closeSync(file);
	}
}

const sameContents = (a: string, b: string) =>
	statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));
