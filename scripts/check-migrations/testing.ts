// A small repo for the tests to change. Importing this makes one for each test.
import { execFileSync } from 'node:child_process';
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { DECLARED, JOURNAL, ROWS, SCHEMA } from './migrations.ts';

export const REPO = join(import.meta.dirname, '../..');
export const MAIN_TIME = 1000;

export const schema = (person = '') => `
	import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
	export const people = sqliteTable('people', {
		id: integer('id').primaryKey(),
		name: text('name').notNull(),
		email: text('email')${person}
	});
	export const meals = sqliteTable('meals', {
		id: integer('id').primaryKey(),
		personId: integer('person_id').notNull().references(() => people.id, { onDelete: 'cascade' }),
		calories: integer('calories')
	});
`;

export let work: string;
/** A small repo whose main has one migration, 0000_start. Each test gets a copy of it. */
let template: string;
export let root: string;

/** Points the helpers at another folder, until the next test. */
export const moveTo = (folder: string) => (root = folder);

export const write = (file: string, contents: string) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), contents);
};
export const read = (file: string) => readFileSync(join(root, file), 'utf8');
export const git = (...args: string[]) =>
	execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
		cwd: root,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe']
	});
export const commit = () => {
	git('add', '.');
	git('commit', '--quiet', '--no-verify', '--no-gpg-sign', '-m', 'Test');
};

/** Changes the entries in the journal. */
export function editJournal(edit: (entries: { tag: string; when: number }[]) => unknown[]) {
	const { entries, ...rest } = JSON.parse(read(JOURNAL));
	write(JOURNAL, JSON.stringify({ ...rest, entries: edit(entries) }));
}

export function addMigration(tag: string, sql: string, when = MAIN_TIME + 1) {
	write(`drizzle/${tag}.sql`, sql);
	editJournal((entries) => [
		...entries,
		{ idx: entries.length, version: '6', when, tag, breakpoints: true }
	]);
}

export const declare = (...changes: object[]) =>
	write(DECLARED, JSON.stringify(changes.map((change) => ({ why: 'A test', ...change }))));

beforeAll(() => {
	work = mkdtempSync(join(tmpdir(), 'check-migrations-'));
	template = root = join(work, 'template');
	write('.gitignore', 'node_modules\n');
	write(SCHEMA, schema());
	symlinkSync(join(REPO, 'node_modules'), join(root, 'node_modules'));
	execFileSync(
		process.execPath,
		[
			join(REPO, 'node_modules/drizzle-kit/bin.cjs'),
			'generate',
			'--dialect=sqlite',
			`--schema=${SCHEMA}`,
			'--name=start'
		],
		{ cwd: root, stdio: 'ignore' }
	);
	editJournal(([entry]) => [{ ...entry, when: MAIN_TIME }]);
	write(
		`${ROWS}/0000_start.sql`,
		`INSERT INTO people VALUES (1, 'Ann', 'ann@example.com'), (2, 'Ben', NULL);
		INSERT INTO meals VALUES (1, 1, 500), (2, 1, 600), (3, 2, 700);`
	);
	write(DECLARED, '[]');
	git('init', '--quiet', '--template=', '--initial-branch=main');
	// A commit would otherwise leave git's maintenance running in the background, and its lock file
	// can vanish while a test's copy of the template is being made.
	git('config', 'maintenance.auto', 'false');
	commit();
	git('update-ref', 'refs/remotes/origin/main', 'HEAD');
	git('checkout', '--quiet', '-b', 'branch');
}, 30_000);

afterAll(() => rmSync(work, { recursive: true }));

beforeEach(() => {
	root = mkdtempSync(join(work, 'repo-'));
	cpSync(template, root, { recursive: true, verbatimSymlinks: true });
});

/** Moves `origin/main` on by a commit, and leaves the branch where it was. */
export function advanceMain(change: () => void) {
	git('checkout', '--quiet', 'main');
	change();
	commit();
	git('update-ref', 'refs/remotes/origin/main', 'HEAD');
	git('checkout', '--quiet', 'branch');
}
