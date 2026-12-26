import { json } from '@sveltejs/kit';
import { LISTS_FORMAT, type Lists } from '#lib/offline/format.ts';
import { getDb } from '#lib/server/db/index.ts';
import { oftenFoods } from '#lib/server/log/often.ts';
import { mealsToLog } from '#lib/server/meals/index.ts';
import type { RequestHandler } from './$types';

/** What can be added without a connection. `src/lib/offline/lists.ts` keeps it on the device. */
export const GET: RequestHandler = ({ locals }) => {
	const db = getDb();
	const { id } = locals.user!;
	return json({
		format: LISTS_FORMAT,
		often: oftenFoods(db, id),
		meals: mealsToLog(db, id)
	} satisfies Lists);
};
