import { getDb } from '#lib/server/db/index.ts';
import { myFoods } from '#lib/server/foods/manage.ts';
import { mealsToLog } from '#lib/server/meals/index.ts';
import { listRecipes } from '#lib/server/recipes/index.ts';
import type { PageServerLoad } from './$types';

/** All three lists. The address says which one shows, so changing it asks the server for nothing. */
export const load: PageServerLoad = ({ locals }) => {
	const db = getDb();
	const userId = locals.user!.id;
	return {
		...myFoods(db, userId),
		meals: mealsToLog(db, userId),
		recipes: listRecipes(db, userId).filter((recipe) => recipe.mine)
	};
};
