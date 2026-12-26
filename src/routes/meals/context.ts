/** Where someone came to the saved meals from, carried in the address from page to page. */
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import type { Db } from '#lib/server/db/index.ts';
import { isMeal } from '#lib/ui/meals.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Cookies } from '@sveltejs/kit';

export function context(db: Db, userId: number, cookies: Cookies, url: URL) {
	const { today, timeZone } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));
	const day = url.searchParams.get('day');
	const meal = url.searchParams.get('meal');
	return {
		timeZone,
		today,
		day: day && isDay(day) ? day : today,
		/** Null to have the device pick one from its own clock. */
		meal: isMeal(meal) ? meal : null
	};
}
