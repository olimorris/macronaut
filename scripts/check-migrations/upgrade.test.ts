import { describe, expect, test } from 'vitest';
import { readMain } from './main.ts';
import { ROWS } from './migrations.ts';
import { addMigration, advanceMain, declare, git, MAIN_TIME, root, write } from './testing.ts';
import { checkUpgrade } from './upgrade.ts';

const upgrade = () => checkUpgrade(root, readMain(root, {}));

describe('upgrade', { timeout: 30_000 }, () => {
	const REBUILD = [
		'CREATE TABLE new_people (id integer PRIMARY KEY, name text NOT NULL, email text)',
		'INSERT INTO new_people SELECT * FROM people',
		'DROP TABLE people',
		'ALTER TABLE new_people RENAME TO people'
	];
	const statements = (sql: string[]) => sql.join(';--> statement-breakpoint\n');

	test('rebuilding a table with its rows passes', () => {
		addMigration('0001_rebuild', statements(REBUILD));

		expect(upgrade()).toEqual([]);
	});

	test('catches an upgrade that only fails when there are rows', () => {
		addMigration(
			'0001_strict',
			statements([
				'CREATE TABLE new_people (id integer PRIMARY KEY, name text NOT NULL, email text NOT NULL)',
				...REBUILD.slice(1)
			])
		);

		expect(upgrade()).toEqual([
			expect.stringMatching(/0001_strict\.sql: the upgrade fails.*new_people\.email/)
		]);
	});

	test('catches links to rows that are gone, and names the tables', () => {
		addMigration('0001_unlink', 'DELETE FROM people WHERE id = 2;');

		expect(upgrade()).toEqual([expect.stringContaining('from meals to people')]);
	});

	test.each([
		[
			'a changed value',
			'UPDATE meals SET calories = 0 WHERE id = 2',
			'meals.calories changed in 1'
		],
		['a cleared value', 'UPDATE people SET email = NULL', 'people.email changed in 1 row'],
		['a lost row', 'DELETE FROM meals WHERE id = 3', 'meals has 1 row lost'],
		['a dropped column', 'ALTER TABLE people DROP email', 'column people.email is gone'],
		['a dropped table', 'DROP TABLE meals', 'table meals is gone']
	])('catches %s', (_, sql, message) => {
		addMigration('0001_lossy', sql);

		expect(upgrade()).toEqual([expect.stringContaining(message)]);
	});

	test('catches a changed row in a table with no primary key', () => {
		advanceMain(() => {
			addMigration('0001_notes', 'CREATE TABLE notes (text text);');
			write(`${ROWS}/0001_notes.sql`, "INSERT INTO notes VALUES ('a'), ('a'), ('b');");
		});
		git('merge', '--quiet', '--ff-only', 'main');
		addMigration(
			'0002_lossy',
			statements([
				'DELETE FROM notes WHERE rowid = 1',
				"UPDATE notes SET text = 'c' WHERE text = 'b'"
			]),
			MAIN_TIME + 2
		);

		expect(upgrade()).toEqual([expect.stringContaining('notes has 2 rows lost or changed')]);
	});

	describe('declared changes', () => {
		const migration = '0001_lossy';

		test.each([
			['a column', 'UPDATE meals SET calories = 0', { table: 'meals', columns: ['calories'] }],
			['some rows', 'DELETE FROM meals WHERE id = 3', { table: 'meals', rows: 'calories > 600' }],
			[
				'a column in some rows',
				'UPDATE meals SET calories = 0 WHERE id = 3',
				{ table: 'meals', columns: ['calories'], rows: 'id = 3' }
			],
			['a primary key', 'UPDATE meals SET id = id + 10', { table: 'meals', columns: ['id'] }]
		])('allow %s to change', (_, sql, change) => {
			addMigration(migration, sql);
			declare({ migration, ...change });

			expect(upgrade()).toEqual([]);
		});

		// The rows look alike without the declared column, so they could be paired up wrongly.
		test('allow one of two similar rows to change in a table with no primary key', () => {
			advanceMain(() => {
				addMigration('0001_notes', 'CREATE TABLE notes (text text, n integer);');
				write(`${ROWS}/0001_notes.sql`, "INSERT INTO notes VALUES ('a', 1), ('a', 2);");
			});
			git('merge', '--quiet', '--ff-only', 'main');
			// Puts the changed row after the other one.
			addMigration(
				'0002_change',
				statements(['DELETE FROM notes WHERE n = 1', "INSERT INTO notes VALUES ('a', 3)"]),
				MAIN_TIME + 2
			);
			declare({ migration: '0002_change', table: 'notes', columns: ['n'], rows: 'n = 1' });

			expect(upgrade()).toEqual([]);
		});

		test('allow a table to go', () => {
			addMigration(migration, 'DROP TABLE meals');
			declare({ migration, table: 'meals', rows: 'all' });

			expect(upgrade()).toEqual([]);
		});

		test.each([
			[
				'another column',
				'UPDATE meals SET calories = 0, person_id = 1',
				{ table: 'meals', columns: ['calories'] },
				'meals.person_id changed in 1 row'
			],
			[
				'another row',
				'DELETE FROM meals WHERE id > 1',
				{ table: 'meals', rows: 'id = 3' },
				'meals has 1 row lost'
			],
			[
				'a row that goes when only a column was declared',
				'DELETE FROM meals WHERE id = 3',
				{ table: 'meals', columns: ['calories'] },
				'meals has 1 row lost'
			]
		])("don't excuse %s", (_, sql, change, message) => {
			addMigration(migration, sql);
			declare({ migration, ...change });

			expect(upgrade()).toEqual([expect.stringContaining(message)]);
		});

		test("don't excuse another migration that does the same", () => {
			addMigration(migration, 'UPDATE meals SET calories = 0');
			addMigration('0002_again', 'UPDATE meals SET calories = 1', MAIN_TIME + 2);
			declare({ migration, table: 'meals', columns: ['calories'] });

			expect(upgrade()).toEqual([expect.stringContaining('0002_again.sql: meals.calories')]);
		});

		test.each([
			['migration', { migration: '0001_typo', table: 'meals', rows: 'all' }, '0001_typo'],
			['table', { migration, table: 'typo', rows: 'all' }, 'typo'],
			['column', { migration, table: 'people', columns: ['typo'] }, 'people.typo']
		])("fail if the %s doesn't exist", (_, change, name) => {
			addMigration(migration, 'SELECT 1');
			declare(change);

			expect(upgrade()).toEqual([expect.stringContaining(name)]);
		});
	});

	describe('rows', () => {
		test('have to cover a table and a column the branch adds', () => {
			addMigration(
				'0001_more',
				statements(['CREATE TABLE notes (text text)', 'ALTER TABLE people ADD nickname text'])
			);

			const failures = upgrade();

			expect(failures).toEqual([
				expect.stringContaining('notes has no rows'),
				expect.stringContaining('people.nickname has no value')
			]);
			for (const failure of failures) expect(failure).toContain(`${ROWS}/0001_more.sql`);
		});

		test("have to cover main's tables and columns", () => {
			write(`${ROWS}/0000_start.sql`, "INSERT INTO people VALUES (1, 'Ann', NULL);");

			expect(upgrade()).toEqual([
				expect.stringContaining('meals has no rows'),
				expect.stringContaining('people.email has no value')
			]);
		});

		test("load for main's tables when the branch changes those tables", () => {
			addMigration(
				'0001_reshape',
				statements([
					'ALTER TABLE people DROP email',
					"ALTER TABLE people ADD role text NOT NULL DEFAULT 'member'",
					'ALTER TABLE meals RENAME TO dishes'
				])
			);
			declare(
				{ migration: '0001_reshape', table: 'people', columns: ['email'] },
				{ migration: '0001_reshape', table: 'meals', rows: 'all' }
			);

			expect(upgrade()).toEqual([]);
		});

		test('have to be named after a migration', () => {
			write(`${ROWS}/0001_old_name.sql`, 'SELECT 1;');

			expect(upgrade()).toEqual([expect.stringContaining('0001_old_name.sql')]);
		});
	});
});
