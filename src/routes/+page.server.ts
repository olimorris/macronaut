import { getDb } from '#lib/server/db/index.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { loadDay } from '#lib/server/offline/days.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));

	const asked = url.searchParams.get('day');
	return {
		account: String(userId),
		...loadDay(db, userId, asked && isDay(asked) ? asked : now.today, now)
	};
};
