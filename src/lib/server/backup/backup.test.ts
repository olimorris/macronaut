import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createBackup, lastGoodBackup } from '.';
import { openDatabase } from '../db';
import { addLogEntry } from '../log/entries';
import { logEntries, users } from '../db/schema';
import { startNightlyBackups } from './nightly';

let dir: string;
let folder: string;
let client: Database.Database;

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(console, 'log').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	dir = mkdtempSync(join(tmpdir(), 'macronaut-'));
	folder = join(dir, 'backups');
	client = new Database(join(dir, 'test.db'));
	client.exec('CREATE TABLE food (grams integer); INSERT INTO food VALUES (40)');
});

afterEach(() => {
	client.close();
	rmSync(dir, { recursive: true });
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const backups = () => readdirSync(folder).filter((name) => name.endsWith('.db'));
const errors = () => vi.mocked(console.error).mock.calls.map(([message]) => String(message));

/**
 * Marks a column holding a null as NOT NULL. A copy can still be made, and SQLite's integrity check
 * rejects it.
 */
function breakDatabase(db = client) {
	db.exec('CREATE TABLE broken (value integer); INSERT INTO broken VALUES (NULL)');
	db.unsafeMode();
	db.pragma('writable_schema = ON');
	db.exec(
		"UPDATE sqlite_master SET sql = 'CREATE TABLE broken (value integer NOT NULL)' WHERE name = 'broken'"
	);
	db.pragma('writable_schema = RESET');
}

test('a restored backup has the same data, including writes still in the write-ahead log', () => {
	const path = join(dir, 'app.db');
	const db = openDatabase(path);
	db.$client.pragma('journal_mode = WAL');
	db.$client.pragma('wal_autocheckpoint = 0');
	const userId = db
		.insert(users)
		.values({ username: 'Ann', usernameKey: 'ann', role: 'admin', passwordHash: 'x' })
		.returning()
		.get().id;
	addLogEntry(db, {
		userId,
		day: '2026-12-26',
		meal: 'lunch',
		name: 'Oat bar',
		calories: 180,
		addedBy: 'person',
		isEstimate: false
	});
	const before = db.select().from(logEntries).all();

	const backup = createBackup(db.$client, folder, 'nightly');
	db.delete(logEntries).run();
	db.$client.close();
	copyFileSync(backup, path);

	const restored = openDatabase(path);
	const after = restored.select().from(logEntries).all();
	restored.$client.close();
	expect(before).toHaveLength(1);
	expect(after).toEqual(before);
});

test('a copy that fails its integrity check is not kept as a backup', () => {
	breakDatabase();

	expect(() => createBackup(client, folder, 'nightly')).toThrow('integrity check');

	expect(readdirSync(folder)).toEqual([]);
	expect(lastGoodBackup(folder)).toBeUndefined();
});

describe('the last good backup', () => {
	test('is nothing before the first one', () => {
		expect(lastGoodBackup(folder)).toBeUndefined();
	});

	test('is the newest of either kind', () => {
		vi.setSystemTime('2026-12-26T03:00:00Z');
		createBackup(client, folder, 'pre-upgrade');
		vi.setSystemTime('2026-12-27T03:00:00Z');
		createBackup(client, folder, 'nightly');
		expect(lastGoodBackup(folder)).toEqual(new Date('2026-12-27T03:00:00Z'));

		client.exec('INSERT INTO food VALUES (50)');
		vi.setSystemTime('2026-12-27T10:30:15Z');
		createBackup(client, folder, 'pre-upgrade');
		expect(lastGoodBackup(folder)).toEqual(new Date('2026-12-27T10:30:15Z'));
	});
});

test('retrying an upgrade with nothing changed keeps one pre-upgrade backup', () => {
	createBackup(client, folder, 'pre-upgrade');
	vi.advanceTimersByTime(60_000);
	createBackup(client, folder, 'pre-upgrade');
	expect(backups()).toHaveLength(1);

	client.exec('UPDATE food SET grams = 41');
	vi.advanceTimersByTime(60_000);
	createBackup(client, folder, 'pre-upgrade');
	expect(backups()).toHaveLength(2);
});

describe('nightly backups', () => {
	const DAY = 24 * 60 * 60_000;

	/** Local time, because that's what the schedule uses. */
	const at = (day: number, hours: number, minutes = 0) => new Date(2026, 5, day, hours, minutes);

	/** Stops the timers, as stopping the app does. */
	function stopApp() {
		const now = Date.now();
		vi.clearAllTimers(); // Also resets the clock.
		vi.setSystemTime(now);
	}

	beforeEach(() => {
		vi.setSystemTime(at(1, 22));
	});

	test('run at 03:00 each night', () => {
		startNightlyBackups(client, folder);

		vi.advanceTimersByTime(at(2, 2, 59).getTime() - Date.now());
		expect(backups()).toHaveLength(0);

		vi.advanceTimersByTime(60_000);
		expect(lastGoodBackup(folder)).toEqual(at(2, 3));

		vi.advanceTimersByTime(DAY);
		expect(backups()).toHaveLength(2);
		expect(lastGoodBackup(folder)).toEqual(at(3, 3));
		expect(errors()).toEqual([]);
	});

	test('keep the newest 14, and every pre-upgrade backup', () => {
		createBackup(client, folder, 'pre-upgrade');
		startNightlyBackups(client, folder);
		vi.advanceTimersByTime(DAY);
		const [first] = backups().filter((name) => name.startsWith('nightly'));

		vi.advanceTimersByTime(13 * DAY);
		expect(backups()).toHaveLength(15);
		expect(backups()).toContain(first);

		vi.advanceTimersByTime(DAY);
		expect(backups()).toHaveLength(15);
		expect(backups()).not.toContain(first);
		expect(backups().filter((name) => name.startsWith('pre-upgrade'))).toHaveLength(1);
	});

	test('a failed one is logged, deletes nothing, and is tried again the next night', () => {
		startNightlyBackups(client, folder);
		vi.advanceTimersByTime(14 * DAY);
		const good = backups();
		breakDatabase();

		vi.advanceTimersByTime(DAY);

		expect(errors()).toEqual([expect.stringContaining('nightly backup failed')]);
		expect(backups()).toEqual(good);

		client.exec('DROP TABLE broken');
		vi.advanceTimersByTime(DAY);
		expect(lastGoodBackup(folder)).toEqual(at(17, 3));
	});

	test('one missed while the app was stopped is logged at the next start, and not made up', () => {
		startNightlyBackups(client, folder);
		expect(errors()).toEqual([]);
		stopApp();

		vi.setSystemTime(at(2, 9));
		startNightlyBackups(client, folder);

		expect(errors()).toEqual([expect.stringContaining('Missed the nightly backup')]);
		expect(backups()).toEqual([]);
	});

	test('a restart between backups is not reported as a missed one', () => {
		startNightlyBackups(client, folder);
		vi.advanceTimersByTime(DAY);
		stopApp();

		startNightlyBackups(client, folder);

		expect(errors()).toEqual([]);
	});

	test('a backups folder that can’t be written to is logged at startup', () => {
		writeFileSync(folder, 'a file, not a folder');

		startNightlyBackups(client, folder);

		expect(errors()).toEqual([expect.stringContaining("Can't write to the backups folder")]);
	});
});

describe('upgrading the database', () => {
	const migrations = () => join(dir, 'migrations');

	function writeMigrations(...statements: string[]) {
		mkdirSync(join(migrations(), 'meta'), { recursive: true });
		const entries = statements.map((sql, idx) => {
			writeFileSync(join(migrations(), `${idx}.sql`), sql);
			return { idx, version: '6', when: idx + 1, tag: String(idx), breakpoints: true };
		});
		writeFileSync(join(migrations(), 'meta/_journal.json'), JSON.stringify({ entries }));
	}

	const first = 'CREATE TABLE goal (grams integer)';
	const second = 'ALTER TABLE goal ADD COLUMN day text';
	const path = () => join(dir, 'app.db');
	const open = () => openDatabase(path(), migrations()).$client;

	function columns(file: string) {
		const db = new Database(file, { readonly: true });
		const names = db.prepare("SELECT name FROM pragma_table_info('goal')").pluck().all();
		db.close();
		return names;
	}

	test('takes a backup first, and only when there is data and a pending migration', () => {
		writeMigrations(first);
		open().close();
		open().close();
		expect(lastGoodBackup(folder)).toBeUndefined();

		writeMigrations(first, second);
		open().close();

		expect(backups()).toEqual([expect.stringMatching(/^pre-upgrade-/)]);
		expect(columns(join(folder, backups()[0]))).toEqual(['grams']);
		expect(columns(path())).toEqual(['grams', 'day']);
	});

	test('doesn’t happen when the backup fails its check', () => {
		writeMigrations(first);
		const db = open();
		breakDatabase(db);
		db.close();

		writeMigrations(first, second);

		expect(open).toThrow(/pre-upgrade backup .* failed.*integrity check/);
		expect(columns(path())).toEqual(['grams']);
	});
});
