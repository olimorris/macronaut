import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const MIGRATIONS = 'drizzle';
export const JOURNAL = 'drizzle/meta/_journal.json';
export const SCHEMA = 'src/lib/server/db/schema.ts';
export const ROWS = 'src/lib/server/db/upgrade/rows';
export const DECLARED = 'src/lib/server/db/upgrade/declared-changes.json';

export const REDO =
	'See "Redoing a branch\'s migration" in docs/adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md.';

/** One migration in the journal. Its SQL is in `drizzle/<tag>.sql`. */
export interface Entry {
	tag: string;
	/** Drizzle runs a migration only if this is later than the last one the database has had. */
	when: number;
}

export const sqlFile = (tag: string) => `${MIGRATIONS}/${tag}.sql`;

export function parseJournal(json: string, name: string): Entry[] {
	let entries: unknown;
	try {
		entries = JSON.parse(json).entries;
	} catch {
		throw new Error(`${name} isn't valid JSON. Fix it. ${REDO}`);
	}
	if (!Array.isArray(entries) || !entries.every((entry) => typeof entry?.tag === 'string')) {
		throw new Error(`${name} needs a list of entries, each with a tag. Fix it. ${REDO}`);
	}
	return entries;
}

export function readJournal(root: string): Entry[] {
	const path = join(root, JOURNAL);
	if (!existsSync(path)) throw new Error(`${JOURNAL} is missing. Put it back. ${REDO}`);
	return parseJournal(readFileSync(path, 'utf8'), JOURNAL);
}

/** The branch's own migrations. A second entry for one of main's counts as new. */
export function newEntries(branch: Entry[], main: Entry[]): Entry[] {
	const onMain = new Set(main.map(({ tag }) => tag));
	return branch.filter(({ tag }) => !onMain.delete(tag));
}
