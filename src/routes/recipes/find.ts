/** The recipe an address names. */
import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { findRecipe, type OwnRecipe } from '#lib/server/recipes/index.ts';

export function recipeAt(userId: number, id: string) {
	const recipe = findRecipe(getDb(), userId, Number(id));
	if (!recipe) error(404, "That recipe doesn't exist.");
	return recipe;
}

/** As `recipeAt`, for changing it, which only its creator can. */
export function ownRecipeAt(userId: number, id: string): OwnRecipe {
	const recipe = recipeAt(userId, id);
	if (!recipe.mine) error(403, 'Only whoever created this recipe can change it.');
	return recipe;
}
