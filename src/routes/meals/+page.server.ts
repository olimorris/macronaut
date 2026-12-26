import { getDb } from '#lib/server/db/index.ts';
import { mealsToLog } from '#lib/server/meals/index.ts';
import { context } from './context.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	return {
		account: String(userId),
		...context(db, userId, cookies, url),
		meals: mealsToLog(db, userId)
	};
};
