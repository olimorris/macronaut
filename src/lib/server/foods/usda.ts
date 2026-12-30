import { getTableColumns, sql } from 'drizzle-orm';
import foodsFile from '../../../../data/usda/foods.json';
import type { Db } from '../db';
import { usdaFoods, usdaServings } from '../db/schema';

/** A food as `data/usda/foods.json` holds it. Its values are per 100 g, and null means unknown. */
export type UsdaFood = {
	/** The dataset, then the number the USDA keeps for the food between releases. */
	code: string;
	name: string;
	calories: number | null;
	protein: number | null;
	carbs: number | null;
	fat: number | null;
	saturatedFat: number | null;
	sugar: number | null;
	fibre: number | null;
	salt: number | null;
	alcohol: number | null;
	/** In milligrams. */
	caffeine: number | null;
	portions: { name: string; grams: number }[];
};

// Imported, so the build puts it inside the server and `data/` isn't needed to run.
export const usdaData: UsdaFood[] = foodsFile;

/** Rows to a statement, which keeps each within SQLite's limit on values. */
const BATCH = 500;

function batches<T>(rows: T[]): T[][] {
	return Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) =>
		rows.slice(i * BATCH, (i + 1) * BATCH)
	);
}

/** In an upsert, the value that the row being inserted has for each of these columns. */
const incoming = (columns: Record<string, { name: string }>, keys: string[]) =>
	Object.fromEntries(keys.map((key) => [key, sql.raw(`excluded.${columns[key].name}`)]));

/**
 * Puts the USDA's foods and their portions in the database. As for CoFID, a food that's already
 * there is updated where it is, so it keeps its ID, and foods are never deleted. It writes many
 * rows at a time, because there are thousands of foods and this runs at every start.
 */
export function loadUsdaFoods(db: Db, foods = usdaData) {
	const foodUpdate = incoming(getTableColumns(usdaFoods), [
		'name',
		'per',
		'calories',
		'protein',
		'carbs',
		'fat',
		'saturatedFat',
		'sugar',
		'fibre',
		'salt',
		'alcohol',
		'caffeine'
	]);
	const servingUpdate = incoming(getTableColumns(usdaServings), ['multiplier']);

	db.transaction((tx) => {
		const ids = new Map<string, number>();
		for (const batch of batches(foods)) {
			const rows = batch.map((food) => ({ ...food, per: 'g' as const }));
			const saved = tx
				.insert(usdaFoods)
				.values(rows)
				.onConflictDoUpdate({ target: usdaFoods.code, set: foodUpdate })
				.returning({ id: usdaFoods.id, code: usdaFoods.code })
				.all();
			for (const { id, code } of saved) ids.set(code, id);
		}

		const portions = foods.flatMap((food) =>
			food.portions.map(({ name, grams }) => ({
				foodId: ids.get(food.code)!,
				name,
				multiplier: grams / 100
			}))
		);
		const kept: number[] = [];
		for (const batch of batches(portions)) {
			const saved = tx
				.insert(usdaServings)
				.values(batch)
				.onConflictDoUpdate({
					target: [usdaServings.foodId, usdaServings.name],
					set: servingUpdate
				})
				.returning({ id: usdaServings.id })
				.all();
			kept.push(...saved.map(({ id }) => id));
		}
		// Portions that have left a food in the file. Nothing points at a portion, so they can go. A
		// food that has left the file keeps its own.
		const listed = (values: number[]) =>
			sql`(select value from json_each(${JSON.stringify(values)}))`;
		tx.delete(usdaServings)
			.where(
				sql`${usdaServings.foodId} in ${listed([...ids.values()])} and ${usdaServings.id} not in ${listed(kept)}`
			)
			.run();
	});
}
