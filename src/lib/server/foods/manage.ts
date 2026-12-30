/**
 * Creating, changing and deleting foods, and one person's fixes to Open Food Facts foods. Every
 * change checks who's asking, so callers only pass the signed-in person's ID. CoFID and USDA foods can't be
 * changed, so nothing here writes to them.
 *
 * Log entries keep their own copy of a food, so nothing here touches them.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { createdFoods, createdServings, offFixes, offFoods } from '../db/schema.ts';
import { NUTRIENTS, type Nutrient, type Nutrition } from '../log/nutrition.ts';
import { foodName } from '../../ui/food-name.ts';
import { editable } from '../../ui/format.ts';
import { foodFinder } from './search.ts';
import { ingredientSources, type Portion, type SourceFood } from './sources.ts';

/** What a person says about a food. Nutrition is per 100 of `per`, and null means unknown. */
export type FoodValues = Nutrition & { name: string; per: 'g' | 'ml' };

export type CreatedValues = FoodValues & { barcode: string | null; portions: Portion[] };

type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];

function insertPortions(tx: Transaction, foodId: number, portions: Portion[]) {
	for (const portion of portions) {
		tx.insert(createdServings)
			.values({ foodId, ...portion })
			.run();
	}
}

/** Returns the new food's ID. */
export function createFood(db: Db, userId: number, { portions, ...values }: CreatedValues) {
	return db.transaction((tx) => {
		const { id } = tx
			.insert(createdFoods)
			.values({ ...values, createdBy: userId })
			.returning({ id: createdFoods.id })
			.get();
		insertPortions(tx, id, portions);
		return id;
	});
}

/** The food, if this person created it and hasn't deleted it. */
const theirs = (userId: number, id: number) =>
	and(eq(createdFoods.id, id), eq(createdFoods.createdBy, userId), isNull(createdFoods.deletedAt));

/** A food this person can edit, with what the form needs. */
export function ownFood(db: Db, userId: number, id: number) {
	const row = db.select().from(createdFoods).where(theirs(userId, id)).get();
	const food = row && foodFinder(db, userId)('created', id);
	return food && { ...food, barcode: row.barcode };
}

/** False, with nothing changed, if it isn't this person's to change. */
export function updateFood(
	db: Db,
	userId: number,
	id: number,
	{ portions, ...values }: CreatedValues
) {
	return db.transaction((tx) => {
		const { changes } = tx.update(createdFoods).set(values).where(theirs(userId, id)).run();
		if (changes === 0) return false;
		// Nothing points at a portion, so they can be replaced.
		tx.delete(createdServings).where(eq(createdServings.foodId, id)).run();
		insertPortions(tx, id, portions);
		return true;
	});
}

/** Hides the food from everyone. False if it isn't this person's to delete. */
export function deleteFood(db: Db, userId: number, id: number) {
	const { changes } = db
		.update(createdFoods)
		.set({ deletedAt: new Date() })
		.where(theirs(userId, id))
		.run();
	return changes > 0;
}

const fixOf = (userId: number, foodId: number) =>
	and(eq(offFixes.userId, userId), eq(offFixes.foodId, foodId));

/**
 * Saves what a person says an Open Food Facts food should be, for them alone. Only what differs
 * from the food is stored, so the rest still comes from it. False if there's no such food.
 */
export function saveFix(db: Db, userId: number, foodId: number, values: FoodValues) {
	return db.transaction((tx) => {
		const original = tx.select().from(offFoods).where(eq(offFoods.id, foodId)).get();
		const current = foodFinder(db, userId)('off', foodId);
		if (!original || !current) return false;
		const fix = tx.select().from(offFixes).where(fixOf(userId, foodId)).get();

		const name =
			values.name === current.name
				? (fix?.name ?? null)
				: values.name === original.name
					? null
					: values.name;
		const per =
			values.per === current.per
				? (fix?.per ?? null)
				: values.per === original.per
					? null
					: values.per;

		const corrected: Partial<Nutrition> = {};
		const madeUnknown: Nutrient[] = [];
		for (const nutrient of NUTRIENTS) {
			const value = values[nutrient];
			if (value === current[nutrient]) {
				corrected[nutrient] = fix?.[nutrient] ?? null;
				if (fix?.madeUnknown.includes(nutrient)) madeUnknown.push(nutrient);
			} else if (value === null) {
				corrected[nutrient] = null;
				// If the food doesn't give a value either, clearing it only removes the correction.
				if (original[nutrient] !== null) madeUnknown.push(nutrient);
			} else {
				// Compared as a form shows them, so typing the shown value back removes the correction.
				const same = editable(value) === editable(original[nutrient]);
				corrected[nutrient] = same ? null : value;
			}
		}

		tx.delete(offFixes).where(fixOf(userId, foodId)).run();
		const empty =
			name === null &&
			per === null &&
			madeUnknown.length === 0 &&
			NUTRIENTS.every((nutrient) => corrected[nutrient] === null);
		if (!empty) {
			tx.insert(offFixes)
				.values({ userId, foodId, name, per, ...corrected, madeUnknown })
				.run();
		}
		return true;
	});
}

/** Removes this person's fix, so they see the food's own values again. */
export function resetFix(db: Db, userId: number, foodId: number) {
	db.delete(offFixes).where(fixOf(userId, foodId)).run();
}

/** The foods a person created, and the ones they've fixed, each by name. */
export function myFoods(db: Db, userId: number) {
	// Recipes are listed on their own page.
	const all = ingredientSources.flatMap((source) =>
		source.foods(db, userId).map((food) => ({ ...food, source: source.name }))
	);
	const byName = (a: SourceFood, b: SourceFood) => foodName(a).localeCompare(foodName(b), 'en');
	return {
		created: all.filter((food) => food.mine).sort(byName),
		fixed: all.filter((food) => food.fixed).sort(byName)
	};
}
