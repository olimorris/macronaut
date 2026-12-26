import { getDb } from '#lib/server/db/index.ts';
import { listRecipes } from '#lib/server/recipes/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	recipes: listRecipes(getDb(), locals.user!.id)
});
