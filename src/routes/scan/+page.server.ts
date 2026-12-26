import { getDb } from '#lib/server/db/index.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { isMeal } from '#lib/ui/meals.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { PageServerLoad } from './$types';

/** The day and meal chosen on Add food. The barcodes themselves go to its actions. */
export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const { today, timeZone } = todayFor(getDb(), locals.user!.id, cookies.get(TIME_ZONE_COOKIE));
	const day = url.searchParams.get('day');
	const meal = url.searchParams.get('meal');
	return {
		timeZone,
		today,
		day: day && isDay(day) ? day : today,
		/** Null to have the device pick one from its own clock. */
		meal: isMeal(meal) ? meal : null
	};
};
