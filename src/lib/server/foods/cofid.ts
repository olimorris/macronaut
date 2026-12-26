import { inArray, notInArray } from 'drizzle-orm';
import foodsFile from '../../../../data/cofid/foods.json';
import portionsFile from '../../../../data/cofid/portions.json';
import type { Db } from '../db';
import { cofidFoods, cofidServings } from '../db/schema';

/** A figure per 100 of the food, 'Tr' for a trace, or null when there's no reliable one. */
export type Amount = number | 'Tr' | null;

/** A food as `data/cofid/foods.json` holds it. */
export type CofidFood = {
	code: string;
	name: string;
	per: 'g' | 'ml';
	calories: Amount;
	protein: Amount;
	carbs: Amount;
	fat: Amount;
	saturatedFat: Amount;
	sugar: Amount;
	fibre: Amount;
	salt: Amount;
	alcohol: Amount;
};

/** A common portion of a CoFID food, as `data/cofid/portions.json` holds it. */
export type CofidPortion = {
	code: string;
	/** The food's name, so that a reader can tell what the code is. */
	food: string;
	name: string;
	/** Its weight, or its volume for a food that's per 100ml. */
	grams: number;
	/** A page or document where the weight is published, and what it says there. */
	source: string;
	quote: string;
};

// The files are imported, so the build puts them inside the server and `data/` isn't needed to run.
export const cofidData = foodsFile as CofidFood[];
export const cofidPortions: CofidPortion[] = portionsFile;

/** A trace is too small to matter, so it counts as a known 0. */
const known = (amount: Amount) => (amount === 'Tr' ? 0 : amount);

/**
 * Puts CoFID's foods and their portions in the database. A food that's already there is updated
 * where it is, so it keeps its ID. Foods are never deleted, because log entries point at them.
 */
export function loadCofidFoods(db: Db, foods = cofidData, portions = cofidPortions) {
	db.transaction((tx) => {
		for (const food of foods) {
			const row = {
				code: food.code,
				name: food.name,
				per: food.per,
				calories: known(food.calories),
				protein: known(food.protein),
				carbs: known(food.carbs),
				fat: known(food.fat),
				saturatedFat: known(food.saturatedFat),
				sugar: known(food.sugar),
				fibre: known(food.fibre),
				salt: known(food.salt),
				alcohol: known(food.alcohol),
				// CoFID has no figures for it.
				caffeine: null
			};
			tx.insert(cofidFoods)
				.values(row)
				.onConflictDoUpdate({ target: cofidFoods.code, set: row })
				.run();
		}

		const ids = new Map(
			tx
				.select({ code: cofidFoods.code, id: cofidFoods.id })
				.from(cofidFoods)
				.where(
					inArray(
						cofidFoods.code,
						portions.map((p) => p.code)
					)
				)
				.all()
				.map((food) => [food.code, food.id])
		);
		const kept = portions.map((portion) => {
			const foodId = ids.get(portion.code);
			if (foodId === undefined) {
				throw new Error(`The portion "${portion.name}" is for an unknown food, ${portion.code}`);
			}
			const multiplier = portion.grams / 100;
			return tx
				.insert(cofidServings)
				.values({ foodId, name: portion.name, multiplier })
				.onConflictDoUpdate({
					target: [cofidServings.foodId, cofidServings.name],
					set: { multiplier }
				})
				.returning({ id: cofidServings.id })
				.get().id;
		});
		// Portions that have left the file. Nothing points at a portion, so they can go.
		tx.delete(cofidServings).where(notInArray(cofidServings.id, kept)).run();
	});
}
