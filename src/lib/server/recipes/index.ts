/**
 * The one place that changes recipes. Everyone on the install can read every recipe, and every
 * change checks that it's the creator asking, so callers only pass the signed-in person's ID.
 * Log entries keep their own copy of a recipe, so nothing here touches them.
 */
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { recipeIngredients, recipes } from '../db/schema.ts';
import { finder, type FoodResult } from '../foods/finder.ts';
import { ingredientSources } from '../foods/sources.ts';
import { foodOf, isFoodSource, linkTo } from '../log/foods.ts';
import { readRecipes, type RecipeRow } from './source.ts';

/** An ingredient as the editor sends it. A recipe is let through here to be refused by name. */
export const ingredientsSchema = z.array(
	z.object({
		source: z.enum(['cofid', 'usda', 'off', 'created', 'recipe']),
		foodId: z.number().int(),
		amount: z.number()
	})
);

export interface RecipeValues {
	name: string;
	portions: number;
	/** In grams. Null when it wasn't weighed. */
	cookedWeight: number | null;
	ingredients: z.infer<typeof ingredientsSchema>;
}

/** An ingredient. Its food is null once that no longer exists. */
interface Ingredient<Food> {
	amount: number;
	food: Food | null;
}

/**
 * All that anyone but the creator is sent about a food: what the recipe page shows, and where the
 * food came from, so that the page can credit it.
 */
type ShownFood = Required<Pick<FoodResult, 'name' | 'brand' | 'per' | 'calories' | 'source'>>;

type RecipeBase = Pick<RecipeRow, 'id' | 'name' | 'portions' | 'cookedWeight'> &
	Omit<ReturnType<typeof readRecipes>[number], 'recipe' | 'ingredients'>;

/** A recipe as its creator gets it, with each whole food, because editing needs them. */
export type OwnRecipe = RecipeBase & { mine: true; ingredients: Ingredient<FoodResult>[] };

export type Recipe =
	OwnRecipe | (RecipeBase & { mine: false; ingredients: Ingredient<ShownFood>[] });

/**
 * A recipe as the person sees it. The numbers are its creator's, and the ingredients' names are
 * the reader's own, so that one person's fix to a name stays private. A food's other values can
 * be private fixes too, so only the creator is sent those (ADRs 0019 and 0042).
 */
function shown(db: Db, userId: number, rows: RecipeRow[]): Recipe[] {
	const find = finder(db, userId, ingredientSources, { includeDeleted: true });
	const nameOf = (food: FoodResult) => find(food.source, food.id)?.name ?? food.name;
	return readRecipes(db, rows, ingredientSources).map(({ recipe, ingredients, ...nutrition }) => {
		const base = {
			id: recipe.id,
			name: recipe.name,
			portions: recipe.portions,
			cookedWeight: recipe.cookedWeight,
			...nutrition
		};
		if (recipe.createdBy === userId) {
			return {
				...base,
				mine: true,
				ingredients: ingredients.map(({ amount, food }) => ({
					amount,
					food: food && { ...food, name: nameOf(food) }
				}))
			};
		}
		return {
			...base,
			mine: false,
			ingredients: ingredients.map(({ amount, food }) => ({
				amount,
				food: food && {
					name: nameOf(food),
					brand: food.brand ?? null,
					per: food.per,
					calories: food.calories,
					source: food.source
				}
			}))
		};
	});
}

/** Every recipe on the install, by name. */
export function listRecipes(db: Db, userId: number): Recipe[] {
	const rows = db.select().from(recipes).where(isNull(recipes.deletedAt)).all();
	return shown(db, userId, rows).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id - b.id);
}

/** Undefined once it's deleted. */
export function findRecipe(db: Db, userId: number, id: number): Recipe | undefined {
	const rows = db
		.select()
		.from(recipes)
		.where(and(eq(recipes.id, id), isNull(recipes.deletedAt)))
		.all();
	return shown(db, userId, rows)[0];
}

/** The ID of the recipe that a person's AI created with this call, unless it's been deleted. */
export const recipeFromCall = (db: Db, userId: number, callId: string): number | undefined =>
	db
		.select({ id: recipes.id })
		.from(recipes)
		.where(
			and(eq(recipes.createdBy, userId), eq(recipes.callId, callId), isNull(recipes.deletedAt))
		)
		.get()?.id;

/** The recipe, if this person created it and hasn't deleted it. */
const theirs = (userId: number, id: number) =>
	and(eq(recipes.id, id), eq(recipes.createdBy, userId), isNull(recipes.deletedAt));

const above0 = (value: number) => Number.isFinite(value) && value > 0;

/**
 * Saves a new recipe, or without changing anything says why it can't. With an `id` it replaces that
 * recipe, and returns undefined if it isn't this person's to change. A new one keeps the `callId`
 * it's given, for `recipeFromCall`.
 */
export function saveRecipe(
	db: Db,
	userId: number,
	{
		id,
		name,
		portions,
		cookedWeight,
		ingredients,
		callId
	}: RecipeValues & { id?: number; callId?: string }
): { id: number } | { problem: string } | undefined {
	if (!name.trim()) return { problem: 'Give the recipe a name.' };
	if (ingredients.length === 0) return { problem: 'Add at least one ingredient.' };
	if (ingredients.some(({ amount }) => !above0(amount))) {
		return { problem: 'Every ingredient needs an amount above 0.' };
	}
	if (!above0(portions)) return { problem: 'Enter how many portions it makes, above 0.' };
	if (cookedWeight !== null && !above0(cookedWeight)) {
		return { problem: 'Enter a cooked weight above 0, or leave it empty.' };
	}
	if (ingredients.some(({ source }) => source === 'recipe')) {
		return { problem: "A recipe can't have another recipe in it." };
	}

	return db.transaction(
		() => {
			if (id !== undefined && !db.select().from(recipes).where(theirs(userId, id)).get()) return;

			// One that's already in the recipe can stay after it's deleted. A new one can't be added.
			const kept = new Set(
				id === undefined
					? []
					: db
							.select()
							.from(recipeIngredients)
							.where(eq(recipeIngredients.recipeId, id))
							.all()
							.map((row) => foodOf({ ...row, recipeId: null }))
							.map((ref) => ref && `${ref.source}-${ref.foodId}`)
			);
			const live = finder(db, userId, ingredientSources);
			const links = ingredients.map(({ source, foodId, amount }) => {
				const known = kept.has(`${source}-${foodId}`) || live(source, foodId);
				return known && isFoodSource(source)
					? { amount, ...linkTo({ source, foodId }) }
					: undefined;
			});
			if (links.some((link) => !link)) {
				return { problem: "An ingredient doesn't exist any more. Remove it." };
			}

			const values = { name: name.trim(), portions, cookedWeight };
			const recipeId =
				id ??
				db
					.insert(recipes)
					.values({ ...values, createdBy: userId, callId })
					.returning()
					.get().id;
			db.update(recipes).set(values).where(eq(recipes.id, recipeId)).run();
			db.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId)).run();
			links.forEach((link, position) => {
				db.insert(recipeIngredients)
					.values({ ...link!, recipeId, position })
					.run();
			});
			return { id: recipeId };
		},
		{ behavior: 'immediate' }
	);
}

/** Hides it from everyone. False if it isn't this person's to delete. */
export function deleteRecipe(db: Db, userId: number, id: number): boolean {
	const { changes } = db
		.update(recipes)
		.set({ deletedAt: new Date() })
		.where(theirs(userId, id))
		.run();
	return changes > 0;
}
