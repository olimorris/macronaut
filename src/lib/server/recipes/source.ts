/**
 * Recipes as a source of food: a food per 100 g with a "1 portion" portion. Its values are worked
 * out from its ingredients as its creator sees them, so everyone gets the same numbers (ADR 0019).
 */
import { asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { recipeIngredients, recipes } from '../db/schema.ts';
import { finder, type FoodResult } from '../foods/finder.ts';
import type { FoodSource, SourceFood } from '../foods/sources.ts';
import { foodOf } from '../log/foods.ts';
import { recipeNutrition } from './nutrition.ts';

export type RecipeRow = typeof recipes.$inferSelect;

/** Each recipe with its ingredients, their foods as its creator sees them, and its nutrition. */
export function readRecipes(db: Db, rows: RecipeRow[], ingredientSources: FoodSource[]) {
	// Recipes by one creator share a finder, so each source is read once for them all.
	const finders = new Map<number, ReturnType<typeof finder>>();
	const findFor = (creator: number | null) => {
		// Nobody has the ID 0, so a removed creator's recipe uses the foods' shared values.
		const userId = creator ?? 0;
		let find = finders.get(userId);
		if (!find) {
			find = finder(db, userId, ingredientSources, { includeDeleted: true });
			finders.set(userId, find);
		}
		return find;
	};

	const all = Map.groupBy(
		db
			.select()
			.from(recipeIngredients)
			.where(
				inArray(
					recipeIngredients.recipeId,
					rows.map((row) => row.id)
				)
			)
			.orderBy(asc(recipeIngredients.position))
			.all(),
		(ingredient) => ingredient.recipeId
	);

	return rows.map((recipe) => {
		const find = findFor(recipe.createdBy);
		const ingredients = (all.get(recipe.id) ?? []).map((row) => {
			const ref = foodOf({ ...row, recipeId: null });
			const food: FoodResult | null = (ref && find(ref.source, ref.foodId)) ?? null;
			return { amount: row.amount, food };
		});
		return {
			recipe,
			ingredients,
			...recipeNutrition(ingredients, recipe.portions, recipe.cookedWeight)
		};
	});
}

export function recipeSource(ingredientSources: FoodSource[]): FoodSource {
	const foods = (db: Db, userId: number, rows: RecipeRow[]): SourceFood[] =>
		readRecipes(db, rows, ingredientSources).map(({ recipe, per100 }) => ({
			id: recipe.id,
			name: recipe.name,
			per: 'g',
			...per100,
			mine: recipe.createdBy === userId
		}));

	return {
		name: 'recipe',
		foods: (db, userId) =>
			foods(db, userId, db.select().from(recipes).where(isNull(recipes.deletedAt)).all()),
		foodsWithDeleted: (db, userId) => foods(db, userId, db.select().from(recipes).all()),
		// How much a portion weighs doesn't depend on the foods' values, so they aren't read.
		portions: (db, ids) =>
			ids.flatMap((id) => {
				const recipe = db.select().from(recipes).where(eq(recipes.id, id)).get();
				if (!recipe) return [];
				const ingredients = db
					.select({ amount: recipeIngredients.amount })
					.from(recipeIngredients)
					.where(eq(recipeIngredients.recipeId, id))
					.all()
					.map(({ amount }) => ({ amount, food: null }));
				const { portionWeight } = recipeNutrition(
					ingredients,
					recipe.portions,
					recipe.cookedWeight
				);
				return [{ foodId: id, name: '1 portion', multiplier: portionWeight / 100 }];
			})
	};
}
