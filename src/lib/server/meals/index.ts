/**
 * The one place that reads and writes saved meals. As in the log module, callers say whose, and
 * every query is limited to that person, so someone else's meal ID finds nothing. Entries are
 * written through the log module. See ADR 0010.
 */
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Meal } from '../../ui/meals.ts';
import type { Db } from '../db/index.ts';
import { createdFoods, createdServings, savedMealItems, savedMeals } from '../db/schema.ts';
import { foodFinder, type FoodResult } from '../foods/search.ts';
import { addLogEntry, entriesForDay, findEntry, type LogEntry } from '../log/entries.ts';
import { eaten, foodOf, linkTo } from '../log/foods.ts';
import { NUTRIENTS, type Nutrition } from '../log/nutrition.ts';

const value = z.number().finite().nonnegative().nullable();

const typedItem = z
	.object({
		kind: z.literal('typed'),
		name: z.string().trim().nullable(),
		amount: z.number().finite().nonnegative().nullable(),
		amountUnit: z.enum(['g', 'ml']).nullable(),
		...(Object.fromEntries(NUTRIENTS.map((nutrient) => [nutrient, value])) as Record<
			(typeof NUTRIENTS)[number],
			typeof value
		>),
		isEstimate: z.boolean(),
		/** True when its values were typed into the editor, so it has to have calories. */
		entered: z.boolean().optional()
	})
	.refine((item) => (item.amount === null) === (item.amountUnit === null))
	// One that came from a log entry can have unknown calories.
	.refine((item) => !item.entered || item.calories !== null);

const foodItem = z.object({
	kind: z.literal('food'),
	source: z.enum(['cofid', 'off', 'created']),
	foodId: z.number().int(),
	amount: z.number().finite().positive()
});

/** An item as the editor sends it. */
export const itemsSchema = z.array(z.discriminatedUnion('kind', [foodItem, typedItem]));

export type TypedItem = Omit<z.infer<typeof typedItem>, 'entered'> & { entered?: boolean };

/** The values a row has, as an entry or an item. */
const nutritionOf = (row: Nutrition) =>
	Object.fromEntries(NUTRIENTS.map((nutrient) => [nutrient, row[nutrient]])) as Nutrition;

/** An item with its food as the person sees it now. The food is null once it's gone. */
export type Item =
	{ kind: 'food'; amount: number; food: FoodResult | null } | (TypedItem & { food?: never });

export type SavedItem = Item & { id: number };

export interface SavedMeal {
	id: number;
	name: string;
	items: SavedItem[];
}

/**
 * A food as the person should see it. A created food that search no longer returns, because it was
 * deleted, is still read from its row, so that saved meals with it keep working.
 */
function savedFoods(db: Db, userId: number) {
	const find = foodFinder(db, userId);

	return (source: string, id: number): FoodResult | undefined => {
		const found = find(source, id);
		if (found || source !== 'created') return found;

		const row = db.select().from(createdFoods).where(eq(createdFoods.id, id)).get();
		if (!row) return;
		const { name, per } = row;
		const values = nutritionOf(row);
		const portions = db
			.select({ name: createdServings.name, multiplier: createdServings.multiplier })
			.from(createdServings)
			.where(eq(createdServings.foodId, id))
			.orderBy(createdServings.id)
			.all();
		return { source, id, name, per, ...values, portions };
	};
}

type Row = typeof savedMealItems.$inferSelect;

function item(find: ReturnType<typeof savedFoods>, row: Row): SavedItem {
	if (row.kind === 'food') {
		const ref = foodOf(row);
		const food = (ref && find(ref.source, ref.foodId)) ?? null;
		return { id: row.id, kind: 'food', amount: row.amount!, food };
	}
	const { id, name, amount, amountUnit, isEstimate } = row;
	const values = nutritionOf(row);
	return { id, kind: 'typed', name, amount, amountUnit, ...values, isEstimate };
}

const owned = (userId: number, id: number) =>
	and(eq(savedMeals.userId, userId), eq(savedMeals.id, id));

const rowsOf = (db: Db, mealId: number) =>
	db
		.select()
		.from(savedMealItems)
		.where(eq(savedMealItems.mealId, mealId))
		.orderBy(asc(savedMealItems.position))
		.all();

/** A person's saved meals, by name. */
export function listMeals(db: Db, userId: number): SavedMeal[] {
	const find = savedFoods(db, userId);
	return db
		.select()
		.from(savedMeals)
		.where(eq(savedMeals.userId, userId))
		.all()
		.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id - b.id)
		.map(({ id, name }) => ({ id, name, items: rowsOf(db, id).map((row) => item(find, row)) }));
}

export function findMeal(db: Db, userId: number, id: number): SavedMeal | undefined {
	const meal = db.select().from(savedMeals).where(owned(userId, id)).get();
	if (!meal) return;
	const find = savedFoods(db, userId);
	return { id, name: meal.name, items: rowsOf(db, id).map((row) => item(find, row)) };
}

/** The items that would save a logged meal. The entries aren't changed. */
export function itemsFromEntries(db: Db, userId: number, day: string, meal: Meal): Item[] {
	const find = savedFoods(db, userId);
	return entriesForDay(db, userId, day)
		.filter((entry) => entry.meal === meal)
		.map((entry) => fromEntry(find, entry));
}

function fromEntry(find: ReturnType<typeof savedFoods>, entry: LogEntry): Item {
	const ref = foodOf(entry);
	const food = ref && find(ref.source, ref.foodId);
	if (food && entry.amount !== null && entry.amount > 0) {
		return { kind: 'food', amount: entry.amount, food };
	}
	const { name, amount, amountUnit, isEstimate } = entry;
	const values = nutritionOf(entry);
	return { kind: 'typed', name, amount, amountUnit, ...values, isEstimate };
}

/**
 * Saves a new meal, or without changing anything says why it can't. With an `id` it replaces that
 * meal's name and items, and returns undefined if the person has no such meal.
 */
export function saveMeal(
	db: Db,
	userId: number,
	{ id, name, items }: { id?: number; name: string; items: z.infer<typeof itemsSchema> }
): { id: number } | { problem: string } | undefined {
	if (!name.trim()) return { problem: 'Give the meal a name.' };
	if (items.length === 0) return { problem: 'Add at least one item.' };

	return db.transaction(
		() => {
			if (id !== undefined && !db.select().from(savedMeals).where(owned(userId, id)).get()) {
				return;
			}
			const find = savedFoods(db, userId);
			if (items.some((item) => item.kind === 'food' && !find(item.source, item.foodId))) {
				return { problem: "A food in this meal doesn't exist any more. Remove it." };
			}

			const mealId =
				id ?? db.insert(savedMeals).values({ userId, name: name.trim() }).returning().get().id;
			db.update(savedMeals).set({ name: name.trim() }).where(owned(userId, mealId)).run();
			// Items get new IDs, so that logging from an out-of-date list is refused.
			db.delete(savedMealItems).where(eq(savedMealItems.mealId, mealId)).run();
			items.forEach((item, position) => {
				const common = { mealId, position, kind: item.kind, amount: item.amount };
				if (item.kind === 'food') {
					db.insert(savedMealItems)
						.values({ ...common, ...linkTo(item) })
						.run();
				} else {
					db.insert(savedMealItems)
						.values({
							...common,
							...nutritionOf(item),
							name: item.name || null,
							amountUnit: item.amountUnit,
							isEstimate: item.isEstimate
						})
						.run();
				}
			});
			return { id: mealId };
		},
		{ behavior: 'immediate' }
	);
}

/** Returns false if the person has no such meal. */
export function deleteMeal(db: Db, userId: number, id: number): boolean {
	return db.delete(savedMeals).where(owned(userId, id)).run().changes > 0;
}

export interface Log {
	savedId: number;
	day: string;
	meal: Meal;
	/** Each item's ID, with the ID for its entry, made by whoever asks. */
	entries: { id: string; from: number }[];
}

/**
 * Logs a saved meal, one entry for each item in the meal's order. Entries already saved are left as
 * they are, so sending a log twice is harmless, whatever has happened to the meal since. It's all or
 * nothing: if it returns why it couldn't, nothing was saved.
 */
export function logMeal(
	db: Db,
	userId: number,
	{ savedId, day, meal, entries }: Log
): string | undefined {
	return db.transaction(
		() => {
			const missing = entries.filter(({ id }) => !findEntry(db, userId, id));
			if (missing.length === 0) return;

			const saved = findMeal(db, userId, savedId);
			const asked = new Set(entries.map((entry) => entry.from));
			if (
				!saved ||
				asked.size !== saved.items.length ||
				entries.length !== saved.items.length ||
				!saved.items.every((item) => asked.has(item.id))
			) {
				return 'That meal has changed. Reload the page and try again.';
			}
			if (saved.items.some((item) => item.kind === 'food' && !item.food)) {
				return 'A food in this meal no longer exists. Edit the meal to remove it.';
			}

			for (const item of saved.items) {
				const { id } = entries.find((entry) => entry.from === item.id)!;
				if (!missing.some((entry) => entry.id === id)) continue;
				const common = { id, userId, day, meal, addedBy: 'person' } as const;
				if (item.kind === 'food') {
					addLogEntry(db, { ...common, isEstimate: false, ...eaten(item.food!, item.amount) });
				} else {
					const { name, amount, amountUnit, isEstimate } = item;
					const values = nutritionOf(item);
					addLogEntry(db, { ...common, name, amount, amountUnit, isEstimate, ...values });
				}
			}
		},
		{ behavior: 'immediate' }
	);
}
