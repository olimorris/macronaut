import { getDb } from '#lib/server/db/index.ts';
import { listMeals, type SavedItem } from '#lib/server/meals/index.ts';
import { total } from '#lib/server/log/nutrition.ts';
import { forAmount } from '#lib/ui/portion.ts';
import { context } from './context.ts';
import type { PageServerLoad } from './$types';

/** What logging an item now would add in calories. */
const calories = (item: SavedItem) => ({
	calories:
		item.kind === 'typed' ? item.calories : item.food && forAmount(item.food.calories, item.amount)
});

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	return {
		...context(db, userId, cookies, url),
		meals: listMeals(db, userId).map(({ id, name, items }) => ({
			id,
			name,
			/** The items' IDs, in the meal's order. */
			items: items.map((item) => item.id),
			broken: items.some((item) => item.kind === 'food' && !item.food),
			calories: total(items.map(calories), 'calories')
		}))
	};
};
