import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { backupsFolder, createBackup, pruneNightlyBackups } from './index.ts';

const HOUR = 3;
const MINUTE_MS = 60_000;

/**
 * Backs the database up at 03:00 every night, in the server's time zone, for as long as the app
 * runs. Logs an error straight away if one was missed while the app was stopped.
 */
export function startNightlyBackups(client: Database.Database, folder = backupsFolder()) {
	const missed = readNextDue(folder);
	if (missed && missed <= new Date()) {
		console.error(
			`Missed the nightly backup due at ${missed.toISOString()}: the app wasn't running, or stopped before it finished. The next one is at 03:00.`
		);
	}

	let due = nextDue(new Date());
	saveNextDue(folder, due);
	wait();

	function wait() {
		// Timers stand still while the machine sleeps, so look at the clock at least once a minute.
		const ms = Math.min(due.getTime() - Date.now(), MINUTE_MS);
		// `unref` lets the app shut down while this is waiting.
		setTimeout(tick, Math.max(ms, 0)).unref();
	}

	function tick() {
		if (new Date() >= due) {
			runNightlyBackup(client, folder);
			due = nextDue(new Date());
			saveNextDue(folder, due);
		}
		wait();
	}
}

function runNightlyBackup(client: Database.Database, folder: string) {
	try {
		console.log(`Nightly backup saved to ${createBackup(client, folder, 'nightly')}`);
	} catch (error) {
		console.error('The nightly backup failed. Older backups have been kept.', error);
		return;
	}
	try {
		pruneNightlyBackups(folder);
	} catch (error) {
		console.error("The nightly backup is good, but old ones couldn't be deleted.", error);
	}
}

function nextDue(after: Date) {
	const due = new Date(after);
	due.setHours(HOUR, 0, 0, 0);
	if (due <= after) {
		due.setDate(due.getDate() + 1);
		// Again, in case today's 03:00 was moved by the clocks changing.
		due.setHours(HOUR, 0, 0, 0);
	}
	return due;
}

// When the next nightly backup is due is kept in a file, so that the next start can tell whether it
// was missed. The backups can't show that: a failed one leaves nothing, and nor does a new install.

const nextDueFile = (folder: string) => join(folder, 'next-nightly-due.txt');

function readNextDue(folder: string): Date | undefined {
	try {
		return new Date(readFileSync(nextDueFile(folder), 'utf8').trim());
	} catch {
		// It's a new install or a new folder. If it's a folder we can't use, saving will say so.
		return undefined;
	}
}

function saveNextDue(folder: string, due: Date) {
	try {
		mkdirSync(folder, { recursive: true });
		writeFileSync(nextDueFile(folder), `${due.toISOString()}\n`);
	} catch (error) {
		console.error(`Can't write to the backups folder ${folder}. Backups will fail.`, error);
	}
}
