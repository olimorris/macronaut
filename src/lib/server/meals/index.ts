/**
 * The one place that reads and writes saved meals. As in the log module, callers say whose, and
 * every query is limited to that person, so someone else's meal ID finds nothing. Entries are
 * written through the log module. See ADR 0016.
 */
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { ToLog } from '../../offline/waiting.ts';
import type { Meal } from '../../ui/meals.ts';
import { portionOf } from '../../ui/portion.ts';
import type { Db } from '../db/index.ts';
import {
	cofidFoods,
	createdFoods,
	offFoods,
	recipes,
	savedMealItems,
	savedMeals,
	usdaFoods
} from '../db/schema.ts';
import { compareRanks, matcher } from '../foods/match.ts';
import { finderWithDeleted, type FoodResult } from '../foods/search.ts';
import { addLogEntry, entriesForDay, findEntry, type LogEntry } from '../log/entries.ts';
import { eaten, foodOf, linkTo, type FoodRef } from '../log/foods.ts';
import { NUTRIENTS, total, type Nutrition } from '../log/nutrition.ts';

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
		// Left out by older versions of the app, which phones may still hold entries from.
		alcohol: value.default(null),
		caffeine: value.default(null),
		isEstimate: z.boolean(),
		/** True when its values were typed into the editor, so it has to have calories. */
		entered: z.boolean().optional()
	})
	.refine((item) => (item.amount === null) === (item.amountUnit === null))
	// One that came from a log entry can have unknown calories.
	.refine((item) => !item.entered || item.calories !== null);

const foodItem = z.object({
	kind: z.literal('food'),
	source: z.enum(['cofid', 'usda', 'off', 'created', 'recipe']),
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

type Row = typeof savedMealItems.$inferSelect;

function toSavedItem(find: ReturnType<typeof finderWithDeleted>, row: Row): SavedItem {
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
	const find = finderWithDeleted(db, userId);
	return db
		.select()
		.from(savedMeals)
		.where(eq(savedMeals.userId, userId))
		.all()
		.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id - b.id)
		.map(({ id, name }) => ({
			id,
			name,
			items: rowsOf(db, id).map((row) => toSavedItem(find, row))
		}));
}

/** A person's saved meals as the list shows them, with what logging each one now would add. */
export const mealsToLog = (db: Db, userId: number) =>
	listMeals(db, userId).map(({ id, name, items }) => {
		const broken = items.some((item) => item.kind === 'food' && !item.food);
		const toLog = broken ? [] : items.map(whatToLog);
		return {
			id,
			name,
			/** The items' IDs, in the meal's order. */
			itemIds: items.map((item) => item.id),
			/** One of its foods is gone for good, so it can't be logged. */
			broken,
			toLog,
			calories: total(
				toLog.map((item) => item.values),
				'calories'
			)
		};
	});

export type MealToLog = ReturnType<typeof mealsToLog>[number];

function whatToLog(item: Item): ToLog {
	if (item.kind === 'food') {
		const { source, id } = item.food!;
		return {
			// A hidden food still logs from a saved meal.
			food: { source: source as FoodRef['source'], foodId: id, kept: true },
			values: { ...portionOf(item.food!, item.amount), isEstimate: false }
		};
	}
	const { name, amount, amountUnit, isEstimate } = item;
	return { food: null, values: { name, amount, amountUnit, ...nutritionOf(item), isEstimate } };
}

/** Adds one item as an entry. Its food has to have been found. */
export function logItem(
	db: Db,
	to: Pick<LogEntry, 'id' | 'userId' | 'day' | 'meal' | 'addedBy'>,
	item: Item
) {
	if (item.kind === 'food') {
		addLogEntry(db, { ...to, isEstimate: false, ...eaten(item.food!, item.amount) });
		return;
	}
	const { name, amount, amountUnit, isEstimate } = item;
	addLogEntry(db, { ...to, name, amount, amountUnit, isEstimate, ...nutritionOf(item) });
}

export function findMeal(db: Db, userId: number, id: number): SavedMeal | undefined {
	const meal = db.select().from(savedMeals).where(owned(userId, id)).get();
	if (!meal) return;
	const find = finderWithDeleted(db, userId);
	return { id, name: meal.name, items: rowsOf(db, id).map((row) => toSavedItem(find, row)) };
}

/** The saved meal that a person's AI created with this call, if they still have it. */
export function mealFromCall(db: Db, userId: number, callId: string): SavedMeal | undefined {
	const meal = db
		.select({ id: savedMeals.id })
		.from(savedMeals)
		.where(and(eq(savedMeals.userId, userId), eq(savedMeals.callId, callId)))
		.get();
	return meal && findMeal(db, userId, meal.id);
}

/** A person's saved meals that match a search, best first. Names match as they do for foods. */
export function searchMeals(db: Db, userId: number, query: string): SavedMeal[] {
	const rank = matcher(query);
	return listMeals(db, userId)
		.flatMap((meal) => {
			const found = rank(meal.name, false);
			return found ? [{ meal, found }] : [];
		})
		.sort((a, b) => compareRanks(a.found, b.found))
		.map(({ meal }) => meal);
}

/** The items that would save a logged meal. The entries aren't changed. */
export function itemsFromEntries(db: Db, userId: number, day: string, meal: Meal): Item[] {
	const find = finderWithDeleted(db, userId);
	return entriesForDay(db, userId, day)
		.filter((entry) => entry.meal === meal)
		.map((entry) => fromEntry(find, entry));
}

function fromEntry(find: ReturnType<typeof finderWithDeleted>, entry: LogEntry): Item {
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
 * meal's name and items, and returns undefined if the person has no such meal. A new one keeps the
 * `callId` it's given, for `mealFromCall`.
 */
export function saveMeal(
	db: Db,
	userId: number,
	{
		id,
		name,
		items,
		callId
	}: { id?: number; name: string; items: z.infer<typeof itemsSchema>; callId?: string }
): { id: number } | { problem: string } | undefined {
	if (!name.trim()) return { problem: 'Give the meal a name.' };
	if (items.length === 0) return { problem: 'Add at least one item.' };

	return db.transaction(
		() => {
			if (id !== undefined && !db.select().from(savedMeals).where(owned(userId, id)).get()) {
				return;
			}
			const find = finderWithDeleted(db, userId);
			if (items.some((item) => item.kind === 'food' && !find(item.source, item.foodId))) {
				return { problem: "A food in this meal doesn't exist any more. Remove it." };
			}

			const mealId =
				id ??
				db.insert(savedMeals).values({ userId, name: name.trim(), callId }).returning().get().id;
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

/** A saved meal as its rows, which is all it takes to put it back. */
export type MealRows = typeof savedMeals.$inferSelect & { items: Row[] };

/** Deletes a meal and returns what it was, or undefined if the person has no such meal. */
export function takeMeal(db: Db, userId: number, id: number): MealRows | undefined {
	return db.transaction(
		() => {
			const meal = db.select().from(savedMeals).where(owned(userId, id)).get();
			if (!meal) return;
			const items = rowsOf(db, id);
			deleteMeal(db, userId, id);
			return { ...meal, items };
		},
		{ behavior: 'immediate' }
	);
}

/** The table each of an item's food links points at. */
const LINKED = {
	cofidFoodId: cofidFoods,
	usdaFoodId: usdaFoods,
	offFoodId: offFoods,
	createdFoodId: createdFoods,
	recipeId: recipes
};

/**
 * Puts back a meal that `takeMeal` took, with the same IDs, which are never given out again. One
 * that's there already is left as it is.
 */
export function restoreMeal(db: Db, { items, ...meal }: MealRows) {
	db.transaction(
		() => {
			if (db.select().from(savedMeals).where(eq(savedMeals.id, meal.id)).get()) return;
			// A repeated call may have made another meal with it since, and only one can have it.
			const taken = meal.callId !== null && mealFromCall(db, meal.userId, meal.callId);
			db.insert(savedMeals)
				.values({ ...meal, callId: taken ? null : meal.callId })
				.run();

			for (const item of items) {
				const back = { ...item };
				for (const column of Object.keys(LINKED) as (keyof typeof LINKED)[]) {
					const [foods, foodId] = [LINKED[column], item[column]];
					if (foodId === null) continue;
					// Deleting a food's row clears the links to it, and this one would have been too.
					const food = db.select({ id: foods.id }).from(foods).where(eq(foods.id, foodId)).get();
					if (!food) back[column] = null;
				}
				db.insert(savedMealItems).values(back).run();
			}
		},
		{ behavior: 'immediate' }
	);
}

export interface Log {
	savedId: number;
	day: string;
	meal: Meal;
	/** Who is logging it. The person, unless it says otherwise. */
	addedBy?: LogEntry['addedBy'];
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
	{ savedId, day, meal, addedBy = 'person', entries }: Log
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
				logItem(db, { id, userId, day, meal, addedBy }, item);
			}
		},
		{ behavior: 'immediate' }
	);
}
