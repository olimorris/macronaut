import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { Db } from '../db';
import {
	cofidFoods,
	cofidServings,
	createdFoods,
	createdServings,
	offFixes,
	offFoods,
	offServings
} from '../db/schema';

/** A food as one person sees it. Nutrition is per 100 of `per`, and null means unknown. */
export type SourceFood = {
	id: number;
	name: string;
	per: 'g' | 'ml';
	calories: number | null;
	protein: number | null;
	carbs: number | null;
	fat: number | null;
	saturatedFat: number | null;
	sugar: number | null;
	fibre: number | null;
	salt: number | null;
};

/** A named serving. Multiply the food's per-100 values by `multiplier` to get its nutrition. */
export type Portion = { name: string; multiplier: number };

/** Somewhere foods come from. Search knows nothing about a source beyond this. */
export interface FoodSource {
	/** Says which source a result is from. A food's ID is only unique within it. */
	name: string;
	/** Every food this person can find, as they should see it. */
	foods(db: Db, userId: number): SourceFood[];
	/** The portions of the given foods. */
	portions(db: Db, foodIds: number[]): (Portion & { foodId: number })[];
}

type FoodTable = typeof cofidFoods | typeof offFoods | typeof createdFoods;

/** The columns of a food table that a result is made of. */
const columns = (table: FoodTable) => ({
	id: table.id,
	name: table.name,
	per: table.per,
	calories: table.calories,
	protein: table.protein,
	carbs: table.carbs,
	fat: table.fat,
	saturatedFat: table.saturatedFat,
	sugar: table.sugar,
	fibre: table.fibre,
	salt: table.salt
});

const portionsFrom =
	(table: typeof cofidServings | typeof offServings | typeof createdServings) =>
	(db: Db, foodIds: number[]) =>
		db
			.select({ foodId: table.foodId, name: table.name, multiplier: table.multiplier })
			.from(table)
			.where(inArray(table.foodId, foodIds))
			.orderBy(table.id)
			.all();

const cofid: FoodSource = {
	name: 'cofid',
	foods: (db) => db.select(columns(cofidFoods)).from(cofidFoods).all(),
	portions: portionsFrom(cofidServings)
};

/** The person's correction if they made one, and otherwise the food's own value. */
const fixed = <T>(fix: SQLiteColumn, original: SQLiteColumn): SQL<T> =>
	sql<T>`coalesce(${fix}, ${original})`;

const openFoodFacts: FoodSource = {
	name: 'off',
	foods: (db, userId) =>
		db
			.select({
				id: offFoods.id,
				name: fixed<string>(offFixes.name, offFoods.name),
				per: fixed<'g' | 'ml'>(offFixes.per, offFoods.per),
				calories: fixed<number | null>(offFixes.calories, offFoods.calories),
				protein: fixed<number | null>(offFixes.protein, offFoods.protein),
				carbs: fixed<number | null>(offFixes.carbs, offFoods.carbs),
				fat: fixed<number | null>(offFixes.fat, offFoods.fat),
				saturatedFat: fixed<number | null>(offFixes.saturatedFat, offFoods.saturatedFat),
				sugar: fixed<number | null>(offFixes.sugar, offFoods.sugar),
				fibre: fixed<number | null>(offFixes.fibre, offFoods.fibre),
				salt: fixed<number | null>(offFixes.salt, offFoods.salt)
			})
			.from(offFoods)
			.leftJoin(offFixes, and(eq(offFixes.foodId, offFoods.id), eq(offFixes.userId, userId)))
			.all(),
	portions: portionsFrom(offServings)
};

/** Foods that people create are shared by everyone on the install. */
const created: FoodSource = {
	name: 'created',
	foods: (db) => db.select(columns(createdFoods)).from(createdFoods).all(),
	portions: portionsFrom(createdServings)
};

/** What search looks through. A new kind of food joins by adding its source here. */
export const foodSources: FoodSource[] = [cofid, openFoodFacts, created];
