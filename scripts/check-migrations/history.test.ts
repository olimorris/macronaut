import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { checkHistory, checkOrder } from './history.ts';
import { readMain } from './main.ts';
import { addMigration, advanceMain, editJournal, MAIN_TIME, read, root, write } from './testing.ts';

const history = () => checkHistory(root, readMain(root, {}));
const order = () => checkOrder(root, readMain(root, {}));

describe('history', () => {
	const snapshot = 'drizzle/meta/0000_snapshot.json';

	test.each(['drizzle/0000_start.sql', snapshot])('catches an edit to %s', (file) => {
		write(file, `${read(file)} `);

		expect(history()).toEqual([expect.stringContaining(`${file} is on main`)]);
	});

	test.each(['drizzle/0000_start.sql', snapshot])('catches %s being renamed', (file) => {
		renameSync(join(root, file), join(root, file.replace('0000', '0009')));

		expect(history()).toEqual([expect.stringContaining(`${file} is on main`)]);
	});

	test.each([
		['removed', () => []],
		['edited', ([entry]: object[]) => [{ ...entry, when: MAIN_TIME - 1 }]],
		['renamed', ([entry]: object[]) => [{ ...entry, tag: '0000_begin' }]]
	])("catches main's journal entry being %s", (_, edit) => {
		editJournal(edit);

		const failures = history();

		expect(failures).toEqual([expect.stringContaining("main's entry for 0000_start")]);
		expect(failures[0]).toContain('"Redoing a branch\'s migration"');
	});

	test("a branch that's only behind main passes", () => {
		advanceMain(() => addMigration('0001_later', 'ALTER TABLE people ADD later text;'));

		expect([...history(), ...order()]).toEqual([]);
	});
});

describe('order', () => {
	const sql = 'ALTER TABLE people ADD nickname text;';

	test("catches a new migration that isn't later than main's", () => {
		addMigration('0001_nickname', sql, MAIN_TIME);

		const failures = order();

		expect(failures).toEqual([expect.stringMatching(/0001_nickname.*isn't later than 0000_start/)]);
		expect(failures[0]).toContain('"Redoing a branch\'s migration"');
	});

	test("catches a new migration that isn't later than the branch's one before it", () => {
		addMigration('0001_nickname', sql, MAIN_TIME + 2);
		addMigration('0002_age', 'ALTER TABLE people ADD age integer;', MAIN_TIME + 1);

		expect(order()).toEqual([expect.stringMatching(/0002_age.*isn't later than 0001_nickname/)]);
	});

	test('catches main gaining a migration after the branch made its own', () => {
		advanceMain(() => addMigration('0001_later', sql, MAIN_TIME + 5));
		addMigration('0001_nickname', sql, MAIN_TIME + 1);

		expect(order()).toEqual([
			expect.stringMatching(/0001_nickname.*isn't later than 0001_later/),
			expect.stringContaining('Main has gained drizzle/0001_later.sql')
		]);
	});

	test('catches a new .sql file with no journal entry', () => {
		write('drizzle/0001_nickname.sql', sql);

		expect(order()).toEqual([expect.stringContaining('drizzle/0001_nickname.sql has no entry')]);
	});
});
