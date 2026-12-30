import { error, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import { deleteRecipe } from '#lib/server/recipes/index.ts';
import { ownRecipeAt, recipeAt } from '../find.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => ({
	recipe: recipeAt(locals.user!.id, params.id),
	foodUnit: foodUnit(getDb(), locals.user!.id)
});

export const actions: Actions = {
	delete({ locals, params }) {
		const userId = locals.user!.id;
		const { id } = ownRecipeAt(userId, params.id);
		if (!deleteRecipe(getDb(), userId, id)) error(404, "That recipe doesn't exist.");
		redirect(303, '/foods?show=recipes');
	}
};
