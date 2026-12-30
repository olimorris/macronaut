/**
 * The one place that reads and writes log entries. It knows nothing about pages or requests:
 * callers say whose entries, and which day. Everything here is limited to that person, so someone
 * else's entry ID finds nothing.
 */
import { and, asc, between, desc, eq, sql } from 'drizzle-orm';
import { placeBack } from '../../ui/meal-order.ts';
import { MEALS } from '../../ui/meals.ts';
import type { Db } from '../db/index.ts';
import {
	cofidFoods,
	createdFoods,
	logEntries,
	offFoods,
	recipes,
	usdaFoods
} from '../db/schema.ts';
import { NUTRIENTS, type Nutrition } from './nutrition.ts';

export type LogEntry = typeof logEntries.$inferSelect;
export type Meal = LogEntry['meal'];

export interface EntryChanges {
	/** Another meal puts it at the end of that one. */
	meal?: Meal;
	/**
	 * To undo a move: the entry IDs of the meal it goes back to, in order, from when it was there. It
	 * goes back to its place among them.
	 */
	order?: string[];
	/** In the entry's own unit. Only for an entry that has an amount. */
	amount?: number;
	/** The values typed in. Null makes one unknown. One that's left out wasn't typed. */
	nutrition?: Partial<Nutrition>;
}

/** Saves a log entry. If its ID is already saved, the first one is kept and this does nothing. */
export function addLogEntry(db: Db, entry: typeof logEntries.$inferInsert) {
	db.insert(logEntries).values(entry).onConflictDoNothing({ target: logEntries.id }).run();
}

/** Where an entry is in its meal. One that has never changed meal goes by when it was added. */
const placeOf = ({ place, createdAt }: LogEntry) => place ?? createdAt.getTime();
const place = sql`coalesce(${logEntries.place}, ${logEntries.createdAt})`;

/** A person's entries from one day to another, both included, with each meal's in order. */
export function entriesBetween(db: Db, userId: number, from: string, to: string): LogEntry[] {
	return (
		db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.userId, userId), between(logEntries.day, from, to)))
			// Two can be added in the same millisecond, so the row's own order breaks the tie.
			.orderBy(place, asc(logEntries.createdAt), sql`rowid`)
			.all()
	);
}

export const entriesForDay = (db: Db, userId: number, day: string) =>
	entriesBetween(db, userId, day, day);

/** Which meal of the day it is, counting from breakfast. */
const mealOfDay = sql.join(
	[
		sql`case ${logEntries.meal}`,
		...MEALS.map((meal, at) => sql`when ${meal} then ${at}`),
		sql`end`
	],
	sql` `
);

/** Every entry a person has logged, oldest day first, then by meal, with each meal's in order. */
export function allEntries(db: Db, userId: number): LogEntry[] {
	return db
		.select()
		.from(logEntries)
		.where(eq(logEntries.userId, userId))
		.orderBy(asc(logEntries.day), mealOfDay, place, asc(logEntries.createdAt), sql`rowid`)
		.all();
}

/** Every entry a person has logged at a meal, on any day, in the order they were added. */
export function entriesForMeal(db: Db, userId: number, meal: Meal): LogEntry[] {
	return db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.userId, userId), eq(logEntries.meal, meal)))
		.orderBy(asc(logEntries.createdAt), sql`rowid`)
		.all();
}

/** The columns that say which food an entry came from. */
export type FoodColumn = 'cofidFoodId' | 'usdaFoodId' | 'offFoodId' | 'createdFoodId' | 'recipeId';

/**
 * The food links in a person's entries, at any meal and on any day, each once. The most recently
 * added comes first. Entries with no food give a row of nulls.
 */
export function foodLinks(db: Db, userId: number): Pick<LogEntry, FoodColumn>[] {
	const links = {
		cofidFoodId: logEntries.cofidFoodId,
		usdaFoodId: logEntries.usdaFoodId,
		offFoodId: logEntries.offFoodId,
		createdFoodId: logEntries.createdFoodId,
		recipeId: logEntries.recipeId
	};
	return (
		db
			.select(links)
			.from(logEntries)
			.where(eq(logEntries.userId, userId))
			.groupBy(...Object.values(links))
			// Two can be added in the same millisecond, so the row's own order breaks the tie.
			.orderBy(sql`max(${logEntries.createdAt}) desc`, sql`max(rowid) desc`)
			.all()
	);
}

/**
 * The amount in a person's most recently added entry for a food, at any meal and on any day. Entries
 * in another unit aren't counted.
 */
export function latestAmount(
	db: Db,
	userId: number,
	{ column, foodId, unit }: { column: FoodColumn; foodId: number; unit: 'g' | 'ml' }
): number | undefined {
	const entry = db
		.select({ amount: logEntries.amount })
		.from(logEntries)
		.where(
			and(
				eq(logEntries.userId, userId),
				eq(logEntries[column], foodId),
				eq(logEntries.amountUnit, unit)
			)
		)
		.orderBy(desc(logEntries.createdAt), sql`rowid desc`)
		.get();
	return entry?.amount ?? undefined;
}

export interface Copy {
	/** The new entry's ID, made by whoever asks for the copy. */
	id: string;
	/** The ID of the entry to copy. */
	from: string;
}

/**
 * Copies a person's entries to a day and meal, with the same amounts and nutrition. The originals
 * don't change. A copy that's already saved is left as it is, so sending one twice is harmless.
 * Returns false, and saves nothing, if one to be made has no original.
 */
export function copyEntries(
	db: Db,
	userId: number,
	{ day, meal, copies }: { day: string; meal: Meal; copies: Copy[] }
): boolean {
	return db.transaction(
		() => {
			const missing = copies.filter(({ id }) => !findEntry(db, userId, id));
			const found = missing.map(({ id, from }) => ({ id, original: findEntry(db, userId, from) }));
			if (found.some(({ original }) => !original)) return false;

			for (const { id, original } of found) {
				addLogEntry(db, {
					...original!,
					id,
					day,
					meal,
					addedBy: 'person',
					createdAt: new Date(),
					// The original's place is in another meal.
					place: null
				});
			}
			return true;
		},
		{ behavior: 'immediate' }
	);
}

export function findEntry(db: Db, userId: number, id: string): LogEntry | undefined {
	return db.select().from(logEntries).where(owned(userId, id)).get();
}

/**
 * Changes an entry. A new amount scales the values that weren't typed, and unknown ones stay
 * unknown. The food it came from isn't touched. Returns false if the person has no such entry.
 */
export function updateEntry(
	db: Db,
	userId: number,
	id: string,
	{ meal, order, amount, nutrition }: EntryChanges
): boolean {
	return db.transaction(
		() => {
			const entry = findEntry(db, userId, id);
			if (!entry) return false;

			const scaled: Partial<Nutrition> = {};
			if (amount !== undefined) {
				if (entry.amount === null) throw new Error('This entry has no amount to change');
				// There's nothing to scale from an amount of zero.
				if (entry.amount > 0) {
					for (const nutrient of NUTRIENTS) {
						const value = entry[nutrient];
						if (value !== null) scaled[nutrient] = (value * amount) / entry.amount;
					}
				}
			}

			const changes = { meal, amount, ...scaled, ...nutrition };
			if (Object.values(changes).some((value) => value !== undefined)) {
				db.update(logEntries).set(changes).where(owned(userId, id)).run();
			}
			if (meal !== undefined && meal !== entry.meal) putInPlace(db, { ...entry, meal }, order);
			return true;
		},
		{ behavior: 'immediate' }
	);
}

/** The least two places in a meal differ by. Places are in milliseconds, and a day never fills one. */
const STEP = 0.001;

/** Puts an entry at the end of the meal it's now in, or back in its place among `order`. */
export function putInPlace(db: Db, entry: LogEntry, order?: string[]) {
	const others = entriesForDay(db, entry.userId, entry.day).filter(
		({ id, meal }) => meal === entry.meal && id !== entry.id
	);
	const set = (id: string, place: number) =>
		db.update(logEntries).set({ place }).where(owned(entry.userId, id)).run();

	if (!order) {
		// After everything there, and before anything added later.
		set(entry.id, Math.max(Date.now(), ...others.map((other) => placeOf(other) + 1)));
		return;
	}

	const at = placeBack(others, entry.id, order);
	let last = at > 0 ? placeOf(others[at - 1]) : placeOf(others[0] ?? entry) - 1;
	set(entry.id, (last += STEP));
	// Entries added together can share a place, so those below may have to make room.
	for (const other of others.slice(at)) {
		if (placeOf(other) > last) break;
		set(other.id, (last += STEP));
	}
}

/** Returns false if the person has no such entry. */
export function removeEntry(db: Db, userId: number, id: string): boolean {
	return db.delete(logEntries).where(owned(userId, id)).run().changes > 0;
}

/** Where each link to a food goes. */
const FOODS = {
	cofidFoodId: cofidFoods,
	usdaFoodId: usdaFoods,
	offFoodId: offFoods,
	createdFoodId: createdFoods,
	recipeId: recipes
};

/**
 * Puts back a deleted entry as it was, in its place among `order`, which is its meal's entry IDs from
 * when it was there. One that's there already is left as it is. Returns false if someone else has
 * taken its ID.
 */
export function restoreEntry(db: Db, entry: LogEntry, order: string[]): boolean {
	return db.transaction(
		() => {
			if (findEntry(db, entry.userId, entry.id)) return true;

			const back = { ...entry };
			for (const column of Object.keys(FOODS) as FoodColumn[]) {
				const [foods, foodId] = [FOODS[column], entry[column]];
				if (foodId === null) continue;
				// Deleting a food clears the links to it, and this one would have been cleared too.
				const food = db.select({ id: foods.id }).from(foods).where(eq(foods.id, foodId)).get();
				if (!food) back[column] = null;
			}
			addLogEntry(db, back);
			if (!findEntry(db, entry.userId, entry.id)) return false;
			// Its row is a new one, which would put it after any that were added at the same moment.
			putInPlace(db, back, order);
			return true;
		},
		{ behavior: 'immediate' }
	);
}

const owned = (userId: number, id: string) =>
	and(eq(logEntries.userId, userId), eq(logEntries.id, id));
