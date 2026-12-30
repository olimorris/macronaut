import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { openDatabase, type Db } from '.';
import { loadCofidFoods } from '../foods/cofid';
import { goalForDay } from '../goals/goals';
import { addLogEntry, entriesForDay } from '../log/entries';
import { cofidFoods, createdFoods, goals, logEntries, offFixes, offFoods } from './schema';
import { addUser as addUserTo } from './testing';

let db: Db;

beforeEach(() => {
	db = openDatabase(':memory:');
});

afterEach(() => {
	db.$client.close();
});

const addUser = () => addUserTo(db);

const addOffFood = () =>
	db
		.insert(offFoods)
		.values({ barcode: '5000159407236', name: 'Oat bar', per: 'g', calories: 450, sugar: 20 })
		.returning()
		.get();

const lunch = { day: '2026-12-26', meal: 'lunch', addedBy: 'person', isEstimate: false } as const;

test('unknown nutrition reads back as null, and zero as zero', () => {
	db.insert(offFoods).values({ barcode: '1', name: 'Water', per: 'ml', calories: 0 }).run();

	const water = db.select().from(offFoods).where(eq(offFoods.barcode, '1')).get();

	expect(water).toMatchObject({ calories: 0, fibre: null });
});

test("one person's fix changes neither the food nor another person's fix", () => {
	const [ann, ben] = [addUser(), addUser()];
	const food = addOffFood();
	db.insert(offFixes).values({ userId: ben, foodId: food.id, calories: 460 }).run();

	db.insert(offFixes).values({ userId: ann, foodId: food.id, calories: 400 }).run();
	db.update(offFixes)
		.set({ calories: 410 })
		.where(and(eq(offFixes.userId, ann), eq(offFixes.foodId, food.id)))
		.run();

	expect(db.select().from(offFoods).all()).toEqual([food]);
	expect(db.select().from(offFixes).where(eq(offFixes.userId, ben)).get()?.calories).toBe(460);
});

describe('log entries', () => {
	test.each([
		['an Open Food Facts', offFoods, 'offFoodId'],
		['a created', createdFoods, 'createdFoodId']
	] as const)('editing then deleting %s food leaves the entry as it was', (_, table, link) => {
		const userId = addUser();
		const foodId =
			table === offFoods
				? addOffFood().id
				: db
						.insert(createdFoods)
						.values({ name: 'Oat bar', per: 'g', calories: 450, createdBy: userId })
						.returning()
						.get().id;
		const eaten = {
			name: 'Oat bar',
			amount: 40,
			amountUnit: 'g',
			calories: 180,
			sugar: 8
		} as const;
		addLogEntry(db, { ...lunch, ...eaten, userId, [link]: foodId });

		db.update(table).set({ name: 'New recipe', calories: 1, sugar: 1 }).run();
		expect(db.select().from(logEntries).get()).toMatchObject({ ...eaten, [link]: foodId });

		db.delete(table).run();
		expect(db.select().from(logEntries).get()).toMatchObject({ ...eaten, [link]: null });
	});

	test('can hold typed-in calories and macros with no food', () => {
		const typedIn = { calories: 600, protein: 30, carbs: 70, fat: 20 };

		addLogEntry(db, { ...lunch, ...typedIn, userId: addUser() });

		expect(db.select().from(logEntries).get()).toMatchObject({ ...typedIn, name: null });
	});

	test('sending the same ID twice stores one entry', () => {
		const entry = { ...lunch, id: crypto.randomUUID(), userId: addUser(), calories: 600 };

		addLogEntry(db, entry);
		addLogEntry(db, entry);

		expect(db.select().from(logEntries).all()).toHaveLength(1);
	});

	test.each(['2026-02-30', '2026-1-5', '2026-12-26T10:00:00Z'])('rejects the day %s', (day) => {
		const userId = addUser();

		expect(() => addLogEntry(db, { ...lunch, day, userId })).toThrow();
	});
});

test('a later goal leaves the goal for earlier days unchanged', () => {
	const [ann, ben] = [addUser(), addUser()];
	const macros = { protein: 150, carbs: 200, fat: 60 };
	const add = (userId: number, startsOn: string, calories: number) =>
		db
			.insert(goals)
			.values({ userId, startsOn, calories, ...macros })
			.run();
	const caloriesOn = (day: string) => goalForDay(db, ann, day)?.calories;
	add(ann, '2026-01-01', 2000);
	add(ben, '2026-01-05', 3000);

	add(ann, '2026-02-01', 1800);

	expect(caloriesOn('2025-12-31')).toBeUndefined();
	expect(caloriesOn('2026-01-01')).toBe(2000);
	expect(caloriesOn('2026-01-31')).toBe(2000);
	expect(caloriesOn('2026-02-01')).toBe(1800);
	expect(caloriesOn('2026-03-01')).toBe(1800);
});

describe('opening the database', () => {
	let dir: string;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'macronaut-'));
	});

	afterEach(() => {
		rmSync(dir, { recursive: true });
	});

	/** Writes a migrations folder holding the given SQL, one migration each. */
	function writeMigrations(...migrations: string[]) {
		mkdirSync(join(dir, 'meta'), { recursive: true });
		const entries = migrations.map((sql, idx) => {
			writeFileSync(join(dir, `${idx}.sql`), sql);
			return { idx, version: '6', when: idx + 1, tag: String(idx), breakpoints: true };
		});
		writeFileSync(join(dir, 'meta/_journal.json'), JSON.stringify({ entries }));
	}

	/** What a later migration adds to every table with nutrition. */
	const newer = { alcohol: null, caffeine: null };

	/** What a later migration adds to log entries. */
	const unmoved = { place: null };

	/** What a later migration adds to every table that links to foods. */
	const unlinked = { usda_food_id: null };

	const statements = (...sql: string[]) => sql.join('\n--> statement-breakpoint\n');

	test.each([undefined, ''])('fails when the path is %j', (path) => {
		expect(() => openDatabase(path)).toThrow('DATABASE_PATH');
	});

	test('fails when a migration fails', () => {
		writeMigrations('INSERT INTO missing VALUES (1)');

		expect(() => openDatabase(join(dir, 'test.db'), dir)).toThrow('no such table: missing');
	});

	test('adding food editing keeps created foods, portions and fixes as they were', () => {
		// A migrations folder that stops before the one that adds it.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0008_add_food_editing')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		before.exec(`
			INSERT INTO users (id, username, username_key, role, password_hash, created_at)
				VALUES (1, 'Ann', 'ann', 'member', '', 0);
			INSERT INTO created_foods (id, name, per, calories, fat, created_by)
				VALUES (1, 'Sourdough', 'g', 250, 0, 1);
			INSERT INTO created_servings (id, food_id, name, multiplier) VALUES (1, 1, '1 slice', 0.4);
			INSERT INTO off_foods (id, barcode, name, per, calories) VALUES (1, '1', 'Oat bar', 'g', 450);
			INSERT INTO off_fixes (user_id, food_id, calories) VALUES (1, 1, 400);
		`);
		const tables = ['created_foods', 'created_servings', 'off_foods', 'off_fixes'];
		const rows = (client: typeof before) =>
			tables.map((table) => client.prepare(`SELECT * FROM ${table}`).all());
		const had = rows(before);
		before.close();

		const after = openDatabase(path).$client;
		const has = rows(after);
		after.close();

		expect(has).toEqual([
			[{ ...(had[0][0] as object), barcode: null, deleted_at: null, ...newer }],
			had[1],
			[{ ...(had[2][0] as object), brand: null, ...newer, asked_alcohol_caffeine: 0 }],
			[{ ...(had[3][0] as object), made_unknown: '[]', ...newer }]
		]);
	});

	test('adding recipes keeps log entries, saved meals and their food links', () => {
		// A migrations folder that stops before the one that adds them.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0009_add_recipes')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		before.exec(`
			INSERT INTO users (id, username, username_key, role, password_hash, created_at)
				VALUES (1, 'Ann', 'ann', 'member', '', 0);
			INSERT INTO cofid_foods (id, code, name, per) VALUES (1, '1', 'Rice', 'g');
			INSERT INTO off_foods (id, barcode, name, per) VALUES (1, '1', 'Oat bar', 'g');
			INSERT INTO created_foods (id, name, per, created_by) VALUES (1, 'Sourdough', 'g', 1);
			INSERT INTO log_entries (id, user_id, day, meal, calories, added_by, is_estimate,
					created_at, cofid_food_id, off_food_id, created_food_id)
				VALUES ('a', 1, '2026-12-26', 'lunch', 1, 'person', 0, 1, 1, NULL, NULL),
					('b', 1, '2026-12-26', 'lunch', 2, 'ai', 1, 2, NULL, 1, NULL),
					('c', 1, '2026-12-26', 'dinner', 3, 'person', 0, 3, NULL, NULL, 1);
			INSERT INTO saved_meals (id, user_id, name, created_at) VALUES (1, 1, 'Usual', 0);
			INSERT INTO saved_meal_items (meal_id, position, kind, amount, cofid_food_id,
					off_food_id, created_food_id)
				VALUES (1, 0, 'food', 10, 1, NULL, NULL), (1, 1, 'food', 20, NULL, 1, NULL),
					(1, 2, 'food', 30, NULL, NULL, 1);
		`);
		const tables = ['log_entries', 'saved_meals', 'saved_meal_items'];
		const rows = (client: typeof before) =>
			tables.map((table) => client.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all());
		const had = rows(before);
		before.close();

		const after = openDatabase(path).$client;
		const has = rows(after);
		after.close();

		const linked = (list: unknown[]) =>
			list.map((row) => ({ ...(row as object), recipe_id: null, ...newer, ...unlinked }));
		// A later migration adds this one.
		const meals = had[1].map((row) => ({ ...(row as object), call_id: null }));
		const logged = linked(had[0]).map((row) => ({ ...row, ...unmoved }));
		expect(has).toEqual([logged, meals, linked(had[2])]);
	});

	test('adding weights keeps existing accounts as they were, in kg', () => {
		// A migrations folder that stops before the one that adds them.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0010_add_weights')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		before.exec(`
			INSERT INTO users (id, username, username_key, email, role, password_hash, created_at,
					main_number, time_zone)
				VALUES (1, 'Ann', 'ann', 'ann@example.com', 'admin', 'hash', 5, 'eaten', 'Europe/London'),
					(2, 'Ben', 'ben', NULL, 'member', 'other', 6, 'left', NULL);
			INSERT INTO log_entries (id, user_id, day, meal, calories, added_by, is_estimate, created_at)
				VALUES ('a', 1, '2026-12-26', 'lunch', 1, 'person', 0, 1);
		`);
		const rows = (client: typeof before, table: string) =>
			client.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as object[];
		const [users, logged] = [rows(before, 'users'), rows(before, 'log_entries')];
		before.close();

		const after = openDatabase(path).$client;
		const has = [rows(after, 'users'), rows(after, 'log_entries')];
		after.close();

		expect(has).toEqual([
			users.map((user) => ({ ...user, weight_unit: 'kg', country: null, food_unit: null })),
			logged.map((entry) => ({ ...entry, ...newer, ...unmoved, ...unlinked }))
		]);
	});

	test('adding alcohol and caffeine keeps every row, and CoFID foods get their alcohol', () => {
		// A migrations folder that stops before the one that adds them.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0014_add_alcohol_and_caffeine')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		before.exec(`
			INSERT INTO users (id, username, username_key, role, password_hash, created_at)
				VALUES (1, 'Ann', 'ann', 'member', '', 0);
			INSERT INTO cofid_foods (id, code, name, per, calories)
				VALUES (41, '17-506', 'An old name', 'ml', 1), (42, 'gone', 'Left CoFID', 'g', 5);
			INSERT INTO off_foods (id, barcode, name, brand, per, calories)
				VALUES (1, '1', 'Lager', 'Brewer', 'ml', 41);
			INSERT INTO off_fixes (user_id, food_id, calories, made_unknown) VALUES (1, 1, 40, '["salt"]');
			INSERT INTO created_foods (id, name, per, calories, created_by) VALUES (1, 'Cider', 'ml', 45, 1);
			INSERT INTO log_entries (id, user_id, day, meal, name, calories, added_by, is_estimate,
					created_at, cofid_food_id)
				VALUES ('a', 1, '2026-12-26', 'dinner', 'Bitter', 170, 'person', 0, 1, 41);
			INSERT INTO saved_meals (id, user_id, name, created_at) VALUES (1, 1, 'Pub', 0);
			INSERT INTO saved_meal_items (meal_id, position, kind, name, calories)
				VALUES (1, 0, 'typed', 'Crisps', 130);
		`);
		const tables = [
			...['cofid_foods', 'off_foods', 'off_fixes', 'created_foods', 'log_entries'],
			...['saved_meals', 'saved_meal_items']
		];
		const rows = (client: typeof before) =>
			tables.map((table) => client.prepare(`SELECT * FROM ${table}`).all() as object[]);
		const had = rows(before);
		before.close();

		const upgraded = openDatabase(path);
		const has = rows(upgraded.$client);
		const [cofid, off, fixes, made, logged, meals, items] = had;
		const added = (list: object[]) => list.map((row) => ({ ...row, ...newer }));
		// A later migration adds this one.
		const named = meals.map((row) => ({ ...row, call_id: null }));
		expect(has).toEqual([
			added(cofid),
			added(off).map((row) => ({ ...row, asked_alcohol_caffeine: 0 })),
			...[added(fixes), added(made)],
			added(logged).map((row) => ({ ...row, ...unmoved, ...unlinked })),
			...[named, added(items).map((row) => ({ ...row, ...unlinked }))]
		]);

		loadCofidFoods(upgraded);
		const bitter = upgraded.select().from(cofidFoods).where(eq(cofidFoods.code, '17-506')).get();
		const entry = upgraded.select().from(logEntries).get();
		upgraded.$client.close();

		expect(bitter).toMatchObject({ id: 41, caffeine: null });
		expect(bitter!.alcohol).toBeGreaterThan(0);
		expect(entry).toMatchObject({ calories: 170, cofidFoodId: 41, ...newer });
	});

	test('adding weight codes keeps existing accounts, keys and weights as they were', () => {
		// A migrations folder that stops before the one that adds them.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0013_add_weight_codes')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		before.exec(`
			INSERT INTO users (id, username, username_key, role, password_hash, created_at)
				VALUES (1, 'Ann', 'ann', 'member', 'hash', 5);
			INSERT INTO keys (id, user_id, name, token_hash, scope, created_at)
				VALUES ('k', 1, 'Laptop', 'hash', 'log:read', 6);
			INSERT INTO weights (id, user_id, kg, day, time, source, created_at)
				VALUES ('w', 1, 80.123, '2026-12-26', '07:05', 'typed', 7);
		`);
		const rows = (client: typeof before) =>
			['users', 'keys', 'weights'].map((table) => client.prepare(`SELECT * FROM ${table}`).all());
		const had = rows(before);
		before.close();

		const after = openDatabase(path).$client;
		const has = rows(after);
		const codes = after.prepare('SELECT * FROM weight_codes').all();
		after.close();

		// Later migrations add the country and food unit, which stay empty for those already here.
		const [users, keys, weights] = had;
		const unpicked = users.map((user) => ({ ...(user as object), country: null, food_unit: null }));
		expect(has).toEqual([unpicked, keys, weights]);
		expect(codes).toEqual([]);
	});

	test('adding calls keeps saved meals and recipes, however many a person has', () => {
		// A migrations folder that stops before the one that adds them.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0015_add_created_by_calls')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		before.exec(`
			INSERT INTO users (id, username, username_key, role, password_hash, created_at)
				VALUES (1, 'Ann', 'ann', 'member', '', 0);
			INSERT INTO saved_meals (id, user_id, name, created_at) VALUES (1, 1, 'A', 0), (2, 1, 'B', 0);
			INSERT INTO recipes (id, name, portions, created_by, created_at)
				VALUES (1, 'C', 2, 1, 0), (2, 'D', 4, 1, 0), (3, 'E', 1, NULL, 0);
		`);
		const rows = (client: typeof before) =>
			['saved_meals', 'recipes'].map((table) =>
				client.prepare(`SELECT * FROM ${table} ORDER BY id`).all()
			);
		const had = rows(before);
		before.close();

		const after = openDatabase(path).$client;
		const has = rows(after);
		after.close();

		expect(has).toEqual(
			had.map((list) => list.map((row) => ({ ...(row as object), call_id: null })))
		);
	});

	test('adding places keeps every log entry, and each meal in the order it was', () => {
		// A migrations folder that stops before the one that adds them.
		cpSync('drizzle', dir, { recursive: true });
		const journal = join(dir, 'meta/_journal.json');
		const { entries, ...rest } = JSON.parse(readFileSync(journal, 'utf8'));
		const earlier = entries.slice(
			0,
			entries.findIndex((entry: { tag: string }) => entry.tag === '0016_add_entry_place')
		);
		writeFileSync(journal, JSON.stringify({ ...rest, entries: earlier }));
		const path = join(dir, 'test.db');
		const before = openDatabase(path, dir).$client;
		// Out of order, and with some added in the same moment.
		before.exec(`
			INSERT INTO users (id, username, username_key, role, password_hash, created_at)
				VALUES (1, 'Ann', 'ann', 'member', '', 0);
			INSERT INTO log_entries (id, user_id, day, meal, calories, added_by, is_estimate, created_at)
				VALUES ('z', 1, '2026-12-26', 'lunch', 1, 'person', 0, 1798272000000),
					('c', 1, '2026-12-26', 'lunch', 2, 'ai', 1, 1798270000000),
					('b', 1, '2026-12-26', 'lunch', 3, 'person', 0, 1798272000000),
					('d', 1, '2026-12-26', 'dinner', 4, 'person', 0, 1798271000000),
					('a', 1, '2026-12-26', 'lunch', NULL, 'person', 0, 1798272000000);
		`);
		// As the app listed them before there were places.
		const had = before.prepare('SELECT * FROM log_entries ORDER BY created_at, rowid').all() as {
			id: string;
			meal: string;
		}[];
		before.close();

		const upgraded = openDatabase(path);
		const has = upgraded.$client
			.prepare('SELECT * FROM log_entries ORDER BY created_at, rowid')
			.all();
		const listed = entriesForDay(upgraded, 1, '2026-12-26');
		upgraded.$client.close();

		expect(has).toEqual(had.map((row) => ({ ...row, ...unmoved, ...unlinked })));
		for (const meal of ['lunch', 'dinner']) {
			const ids = (list: { id: string; meal: string }[]) =>
				list.filter((entry) => entry.meal === meal).map(({ id }) => id);
			expect(ids(listed)).toEqual(ids(had));
		}
	});

	test('a migration that rebuilds a table keeps the rows pointing at it', () => {
		const path = join(dir, 'test.db');
		const create = statements(
			'CREATE TABLE food (id integer PRIMARY KEY)',
			'CREATE TABLE serving (food_id integer REFERENCES food(id) ON DELETE CASCADE)'
		);
		writeMigrations(create);
		const before = openDatabase(path, dir).$client;
		before.exec('INSERT INTO food VALUES (1); INSERT INTO serving VALUES (1)');
		before.close();

		writeMigrations(
			create,
			statements(
				'CREATE TABLE new_food (id integer PRIMARY KEY, name text)',
				'INSERT INTO new_food (id) SELECT id FROM food',
				'DROP TABLE food',
				'ALTER TABLE new_food RENAME TO food'
			)
		);
		const after = openDatabase(path, dir).$client;
		const servings = after.prepare('SELECT food_id FROM serving').all();
		after.close();

		expect(servings).toEqual([{ food_id: 1 }]);
	});
});
