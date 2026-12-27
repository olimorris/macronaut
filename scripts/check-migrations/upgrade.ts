import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { compareData, findBrokenLinks, findEmpty, findUnknownNames, readData } from './data.ts';
import { readDeclared } from './declared.ts';
import type { Main } from './main.ts';
import {
	JOURNAL,
	MIGRATIONS,
	newEntries,
	readJournal,
	ROWS,
	sqlFile,
	type Entry
} from './migrations.ts';

/**
 * Upgrades a database that's on main's migrations and has rows in every table, the way an install
 * does it, and compares its rows before and after.
 */
export function checkUpgrade(root: string, main: Main): string[] {
	const work = mkdtempSync(join(tmpdir(), 'check-upgrade-'));
	// Otherwise the backup made before an upgrade would go where the developer's own backups are.
	const backupsPath = process.env.BACKUPS_PATH;
	delete process.env.BACKUPS_PATH;
	try {
		return upgrade(root, main, work);
	} finally {
		if (backupsPath !== undefined) process.env.BACKUPS_PATH = backupsPath;
		rmSync(work, { recursive: true });
	}
}

function upgrade(root: string, main: Main, work: string): string[] {
	const branch = readJournal(root);
	const added = newEntries(branch, main.entries);
	const { changes, failures } = readDeclared(root, branch);
	failures.push(...findStrayRows(root, branch));

	for (const [file, contents] of main.files) {
		mkdirSync(dirname(join(work, 'main', file)), { recursive: true });
		writeFileSync(join(work, 'main', file), contents);
	}
	const mainFolder = join(work, 'main', MIGRATIONS);
	const branchFolder = join(root, MIGRATIONS);

	const live = join(work, 'live.db');
	buildDatabase(live, mainFolder, main.entries, root, work);
	const emptyOnMain = findEmpty(live);
	failures.push(...emptyOnMain.map((name) => describeEmpty(name, main.entries)));
	const onMain = new Set(
		[...readData(live)].flatMap(([table, { columns }]) => [
			table,
			...columns.map((column) => `${table}.${column}`)
		])
	);
	const inOneGo = join(work, 'in-one-go.db');
	copyFileSync(live, inOneGo);

	// One migration at a time, so that a declared change excuses only the migration it names.
	const lost: string[] = [];
	for (const { tag } of added) {
		const declared = changes.filter(({ migration }) => migration === tag);
		const before = readData(live, declared);
		failures.push(...findUnknownNames(before, declared));
		const problem = migrate(live, folderUpTo(branchFolder, branch, tag, work));
		if (problem) return [...failures, ...lost, `${sqlFile(tag)}: ${problem}`];
		lost.push(...compareData(before, readData(live), tag, declared));
	}
	failures.push(...lost);

	// All together, which is what an install does.
	const problem = migrate(inOneGo, branchFolder);
	if (problem) return [...failures, `${MIGRATIONS}/: ${problem}`];

	const latest = join(work, 'latest.db');
	buildDatabase(latest, branchFolder, branch, root, work);
	const empty = findEmpty(latest).filter((name) => !emptyOnMain.includes(name));
	// If a migration loses a value it shouldn't, that's the failure to fix, and new rows wouldn't help.
	const unexplained = lost.length > 0 ? empty.filter((name) => !onMain.has(name)) : empty;
	return [...failures, ...unexplained.map((name) => describeEmpty(name, branch))];
}

/** Returns what went wrong, if anything did. */
function migrate(path: string, folder: string): string | undefined {
	try {
		openDatabase(path, folder).$client.close();
	} catch (error) {
		const links = findBrokenLinks(path);
		const where = links.length > 0 ? ` The broken links are from ${links.join(', ')}.` : '';
		return `the upgrade fails on a database that has rows. Fix the migration's SQL. ${(error as Error).message}.${where}`;
	}
}

/**
 * Creates a database the way a long-lived install got to where it is. Each file of rows goes in
 * straight after the migration it's named after, so a later migration can change its tables.
 */
function buildDatabase(path: string, folder: string, journal: Entry[], root: string, work: string) {
	for (const { tag } of journal) {
		const rows = `${ROWS}/${tag}.sql`;
		if (!existsSync(join(root, rows))) continue;
		const { $client } = openDatabase(path, folderUpTo(folder, journal, tag, work));
		try {
			$client.exec(readFileSync(join(root, rows), 'utf8'));
		} catch (cause) {
			throw new Error(
				`${rows} doesn't load into a database that's just had ${tag}. Fix its SQL: ${(cause as Error).message}`,
				{ cause }
			);
		} finally {
			$client.close();
		}
	}
	openDatabase(path, folder).$client.close();
}

/** Copies a migrations folder, stopping after one of them. */
function folderUpTo(folder: string, journal: Entry[], tag: string, work: string) {
	const copy = mkdtempSync(join(work, 'migrations-'));
	cpSync(folder, copy, { recursive: true });
	const entries = journal.slice(0, journal.findLastIndex((entry) => entry.tag === tag) + 1);
	writeFileSync(join(copy, JOURNAL.slice(MIGRATIONS.length)), JSON.stringify({ entries }));
	return copy;
}

function findStrayRows(root: string, journal: Entry[]) {
	const path = join(root, ROWS);
	const files = existsSync(path) ? readdirSync(path).filter((name) => name.endsWith('.sql')) : [];
	return files
		.filter((name) => !journal.some(({ tag }) => name === `${tag}.sql`))
		.map(
			(name) =>
				`${ROWS}/${name} isn't named after a migration, so its rows aren't used. If you generated the migration again, give the file its new name.`
		);
}

function describeEmpty(name: string, journal: Entry[]) {
	const file = `${ROWS}/${journal.at(-1)?.tag}.sql`;
	return name.includes('.')
		? `${name} has no value in any row, so losing it wouldn't be noticed. In ${file}, add a row that has one. Create the file if it isn't there.`
		: `${name} has no rows, so losing them wouldn't be noticed. In ${file}, add rows with a value for every column. Create the file if it isn't there.`;
}
