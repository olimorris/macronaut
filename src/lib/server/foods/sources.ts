import { and, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { Db } from '../db';
import {
	cofidFoods,
	cofidServings,
	createdFoods,
	createdServings,
	offFixes,
	offFoods,
	offServings,
	usdaFoods,
	usdaServings
} from '../db/schema';
import type { Nutrient } from '../log/nutrition';
import { recipeSource } from '../recipes/source';

/** A food as one person sees it. Nutrition is per 100 of `per`, and null means unknown. */
export type SourceFood = {
	id: number;
	/** Without the brand. `foodName` puts them together, to show or log. */
	name: string;
	/**
	 * Only for an Open Food Facts food, and empty or null if it isn't known. Foods kept on a device
	 * by older versions of the app don't have it.
	 */
	brand?: string | null;
	per: 'g' | 'ml';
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
	/** True when the person created this food, so they can edit it. */
	mine?: boolean;
	/** True when the person has fixed this food for themselves. */
	fixed?: boolean;
	/** Only for an Open Food Facts food, whose credit links to the product's page there. */
	barcode?: string | null;
};

/** A named serving. Multiply the food's per-100 values by `multiplier` to get its nutrition. */
export type Portion = { name: string; multiplier: number };

/** Somewhere foods come from. Search knows nothing about a source beyond this. */
export interface FoodSource {
	/** Says which source a result is from. A food's ID is only unique within it. */
	name: string;
	/**
	 * For a source of one country's generic foods. Search puts them below the rest for someone from
	 * the other country (ADR 0062).
	 */
	country?: 'uk' | 'us';
	/**
	 * Every food this person can find, as they should see it. A large source may leave out foods
	 * whose names lack one of the `stems`, which search can't match (ADR 0061).
	 */
	foods(db: Db, userId: number, stems?: string[]): SourceFood[];
	/** For a large source: one food by its ID, without reading the rest. */
	food?(db: Db, id: number): SourceFood | undefined;
	/**
	 * For a source that can hide foods: every food it has a row for, hidden ones too. What already
	 * has one, such as a saved meal, keeps working.
	 */
	foodsWithDeleted?(db: Db, userId: number): SourceFood[];
	/** The portions of the given foods. */
	portions(db: Db, foodIds: number[]): (Portion & { foodId: number })[];
}

type FoodTable = typeof cofidFoods | typeof usdaFoods | typeof offFoods | typeof createdFoods;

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
	salt: table.salt,
	alcohol: table.alcohol,
	caffeine: table.caffeine
});

const portionsFrom =
	(
		table: typeof cofidServings | typeof usdaServings | typeof offServings | typeof createdServings
	) =>
	(db: Db, foodIds: number[]) =>
		db
			.select({ foodId: table.foodId, name: table.name, multiplier: table.multiplier })
			.from(table)
			.where(inArray(table.foodId, foodIds))
			.orderBy(table.id)
			.all();

/**
 * SQLite refuses a condition with about 1,000 parts, or a pattern over 50,000 bytes, which a pasted
 * text can reach. Search still checks every word in full.
 */
const MOST_STEMS = 8;
const LONGEST_STEM = 50;

/**
 * True for every name that has all the stems, and also for some that don't: any with a character
 * beyond plain ASCII is kept, because SQLite can't strip its accents as search does.
 */
function mayMatch(name: SQLiteColumn, stems: string[]) {
	const bare = sql`replace(${name}, '''', '')`;
	const each = stems
		.slice(0, MOST_STEMS)
		.map((stem) => sql`${bare} like ${`%${stem.slice(0, LONGEST_STEM)}%`}`);
	return or(and(...each), sql`${name} glob '*[^ -~]*'`);
}

/**
 * A source whose foods ship with the app. There are thousands of them, and their names have no
 * brand, so the database can narrow them by name.
 */
const builtIn = (
	name: string,
	country: 'uk' | 'us',
	table: typeof cofidFoods | typeof usdaFoods,
	servings: typeof cofidServings | typeof usdaServings
): FoodSource => ({
	name,
	country,
	foods: (db, _userId, stems) =>
		db
			.select(columns(table))
			.from(table)
			.where(stems && mayMatch(table.name, stems))
			.all(),
	food: (db, id) => db.select(columns(table)).from(table).where(eq(table.id, id)).get(),
	portions: portionsFrom(servings)
});

/** The person's correction if they made one, and otherwise the food's own value. */
const fixed = <T>(fix: SQLiteColumn, original: SQLiteColumn): SQL<T> =>
	sql<T>`coalesce(${fix}, ${original})`;

/** Like `fixed`, except that the person can also have made the value unknown. */
const fixedNutrient = (nutrient: Nutrient) =>
	sql<number | null>`case
		when exists (select 1 from json_each(${offFixes.madeUnknown}) where value = ${nutrient}) then null
		else ${fixed(offFixes[nutrient], offFoods[nutrient])}
	end`;

const openFoodFacts: FoodSource = {
	name: 'off',
	foods: (db, userId) =>
		db
			.select({
				id: offFoods.id,
				name: fixed<string>(offFixes.name, offFoods.name),
				brand: offFoods.brand,
				per: fixed<'g' | 'ml'>(offFixes.per, offFoods.per),
				calories: fixedNutrient('calories'),
				protein: fixedNutrient('protein'),
				carbs: fixedNutrient('carbs'),
				fat: fixedNutrient('fat'),
				saturatedFat: fixedNutrient('saturatedFat'),
				sugar: fixedNutrient('sugar'),
				fibre: fixedNutrient('fibre'),
				salt: fixedNutrient('salt'),
				alcohol: fixedNutrient('alcohol'),
				caffeine: fixedNutrient('caffeine'),
				fixed: sql`${offFixes.userId} is not null`.mapWith(Boolean),
				barcode: offFoods.barcode
			})
			.from(offFoods)
			.leftJoin(offFixes, and(eq(offFixes.foodId, offFoods.id), eq(offFixes.userId, userId)))
			.all(),
	portions: portionsFrom(offServings)
};

/**
 * Foods that people create are shared by everyone on the install. A deleted one is left out, so it
 * can't be found or newly logged.
 */
const created: FoodSource = {
	name: 'created',
	foods: (db, userId) =>
		db
			.select({
				...columns(createdFoods),
				mine: sql`${createdFoods.createdBy} is ${userId}`.mapWith(Boolean)
			})
			.from(createdFoods)
			.where(isNull(createdFoods.deletedAt))
			.all(),
	foodsWithDeleted: (db) => db.select(columns(createdFoods)).from(createdFoods).all(),
	portions: portionsFrom(createdServings)
};

/** What a recipe can be made of. Recipes aren't among them. */
export const ingredientSources: FoodSource[] = [
	builtIn('cofid', 'uk', cofidFoods, cofidServings),
	builtIn('usda', 'us', usdaFoods, usdaServings),
	openFoodFacts,
	created
];

/** What search looks through. A new kind of food joins by adding its source here. */
export const foodSources: FoodSource[] = [...ingredientSources, recipeSource(ingredientSources)];
