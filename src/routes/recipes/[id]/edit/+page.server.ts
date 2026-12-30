import { error, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import { ownRecipeAt } from '../../find.ts';
import { save } from '../../save.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => ({
	recipe: ownRecipeAt(locals.user!.id, params.id),
	foodUnit: foodUnit(getDb(), locals.user!.id)
});

export const actions: Actions = {
	async default({ locals, params, request }) {
		const userId = locals.user!.id;
		const { id } = ownRecipeAt(userId, params.id);
		const saved = await save(getDb(), userId, request, id);
		if (!saved) error(404, "That recipe doesn't exist.");
		if ('failed' in saved) return saved.failed;
		redirect(303, `/recipes/${id}`);
	}
};
