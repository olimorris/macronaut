import { getDb } from '#lib/server/db/index.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { loadDay } from '#lib/server/offline/days.ts';
import { isMeal } from '#lib/ui/meals.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { PageServerLoad } from './$types';

/** The day and meal chosen on Add food. The barcodes themselves go to its actions. */
export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));
	const { today, timeZone } = now;
	const asked = url.searchParams.get('day');
	const day = asked && isDay(asked) ? asked : today;
	const meal = url.searchParams.get('meal');
	return {
		account: String(userId),
		timeZone,
		today,
		day,
		/** The day's totals, shown beside this screen on a folding phone opened on its side. */
		summary: loadDay(db, userId, day, now),
		/** Null to have the device pick one from its own clock. */
		meal: isMeal(meal) ? meal : null
	};
};
