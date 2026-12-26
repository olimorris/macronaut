import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	unique,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';

// These build new columns on each call, because a Drizzle column belongs to one table.

const id = () => integer('id').primaryKey({ autoIncrement: true });

/** Calories are kcal and the rest are grams. Null means unknown, never zero. */
const nutrition = () => ({
	calories: real('calories'),
	protein: real('protein'),
	carbs: real('carbs'),
	fat: real('fat'),
	saturatedFat: real('saturated_fat'),
	sugar: real('sugar'),
	fibre: real('fibre'),
	salt: real('salt')
});

/** What every food has, whichever source it came from. Its nutrition is per 100 of `per`. */
const food = () => ({
	id: id(),
	name: text('name').notNull(),
	per: text('per', { enum: ['g', 'ml'] }).notNull(),
	...nutrition()
});

/** A named serving. Multiply the food's per-100 values by `multiplier` to get its nutrition. */
const serving = (foodId: () => AnySQLiteColumn) => ({
	id: id(),
	foodId: integer('food_id').notNull().references(foodId, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	multiplier: real('multiplier').notNull()
});

/** Data that belongs to one person, and goes when they do. */
const userId = () =>
	integer('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' });

const isGramsOrMl = (name: string, column: AnySQLiteColumn) =>
	check(name, sql`${column} in ('g', 'ml')`);

/** Days are compared as text, so each has to be a real date written as YYYY-MM-DD. */
const isDay = (name: string, column: AnySQLiteColumn) =>
	check(name, sql`${column} is date(${column})`);

export const users = sqliteTable('users', { id: id() });

export const cofidFoods = sqliteTable(
	'cofid_foods',
	{ ...food(), code: text('code').notNull().unique() },
	(t) => [isGramsOrMl('cofid_foods_per', t.per)]
);

/** Open Food Facts data stays in its own `off_` tables, for licensing. */
export const offFoods = sqliteTable(
	'off_foods',
	{ ...food(), barcode: text('barcode').notNull().unique() },
	(t) => [isGramsOrMl('off_foods_per', t.per)]
);

export const createdFoods = sqliteTable(
	'created_foods',
	{
		...food(),
		createdBy: integer('created_by')
			.notNull()
			.references(() => users.id)
	},
	(t) => [isGramsOrMl('created_foods_per', t.per)]
);

export const cofidServings = sqliteTable(
	'cofid_servings',
	serving(() => cofidFoods.id),
	(t) => [
		unique().on(t.foodId, t.name),
		check('cofid_servings_multiplier', sql`${t.multiplier} > 0`)
	]
);

export const offServings = sqliteTable(
	'off_servings',
	serving(() => offFoods.id),
	(t) => [unique().on(t.foodId, t.name), check('off_servings_multiplier', sql`${t.multiplier} > 0`)]
);

export const createdServings = sqliteTable(
	'created_servings',
	serving(() => createdFoods.id),
	(t) => [
		unique().on(t.foodId, t.name),
		check('created_servings_multiplier', sql`${t.multiplier} > 0`)
	]
);

/** One person's corrections to an Open Food Facts food. Null here means "not corrected". */
export const offFixes = sqliteTable(
	'off_fixes',
	{
		userId: userId(),
		foodId: integer('food_id')
			.notNull()
			.references(() => offFoods.id, { onDelete: 'cascade' }),
		name: text('name'),
		per: text('per', { enum: ['g', 'ml'] }),
		...nutrition()
	},
	(t) => [primaryKey({ columns: [t.userId, t.foodId] }), isGramsOrMl('off_fixes_per', t.per)]
);

/**
 * Something a person ate. The name, amount and nutrition are the entry's own copy, so changing or
 * deleting the food leaves them alone. The nutrition is the total eaten, not per 100.
 */
export const logEntries = sqliteTable(
	'log_entries',
	{
		/** A UUID. The phone can create it, so that sending an entry again is harmless. */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		/** A plain date with no time zone, such as 2026-12-26. */
		day: text('day').notNull(),
		meal: text('meal', { enum: ['breakfast', 'lunch', 'dinner', 'snacks'] }).notNull(),
		/** Name and amount are null when only calories and macros were typed in. */
		name: text('name'),
		amount: real('amount'),
		amountUnit: text('amount_unit', { enum: ['g', 'ml'] }),
		...nutrition(),
		addedBy: text('added_by', { enum: ['person', 'ai'] }).notNull(),
		isEstimate: integer('is_estimate', { mode: 'boolean' }).notNull(),
		createdAt: integer('created_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date()),
		// The food it came from, if any. Deleting the food clears the link.
		cofidFoodId: integer('cofid_food_id').references(() => cofidFoods.id, { onDelete: 'set null' }),
		offFoodId: integer('off_food_id').references(() => offFoods.id, { onDelete: 'set null' }),
		createdFoodId: integer('created_food_id').references(() => createdFoods.id, {
			onDelete: 'set null'
		})
	},
	(t) => [
		index('log_entries_user_day').on(t.userId, t.day),
		isDay('log_entries_day', t.day),
		check('log_entries_meal', sql`${t.meal} in ('breakfast', 'lunch', 'dinner', 'snacks')`),
		check('log_entries_added_by', sql`${t.addedBy} in ('person', 'ai')`),
		isGramsOrMl('log_entries_amount_unit', t.amountUnit),
		check('log_entries_amount_has_unit', sql`(${t.amount} is null) = (${t.amountUnit} is null)`),
		check(
			'log_entries_one_food',
			sql`(${t.cofidFoodId} is not null) + (${t.offFoodId} is not null) + (${t.createdFoodId} is not null) <= 1`
		)
	]
);

/** A person's daily targets from `startsOn` until their next goal starts. */
export const goals = sqliteTable(
	'goals',
	{
		userId: userId(),
		startsOn: text('starts_on').notNull(),
		calories: real('calories').notNull(),
		protein: real('protein').notNull(),
		carbs: real('carbs').notNull(),
		fat: real('fat').notNull()
	},
	(t) => [primaryKey({ columns: [t.userId, t.startsOn] }), isDay('goals_starts_on', t.startsOn)]
);
