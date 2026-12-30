/** Where someone opened a saved meal from, carried in the address and its form actions. */
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import type { Db } from '#lib/server/db/index.ts';
import { isMeal } from '#lib/ui/meals.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Cookies } from '@sveltejs/kit';

export function context(db: Db, userId: number, cookies: Cookies, url: URL) {
	const { today, timeZone } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));
	const day = url.searchParams.get('day');
	const meal = url.searchParams.get('meal');
	const at = {
		timeZone,
		today,
		foodUnit: foodUnit(db, userId),
		day: day && isDay(day) ? day : today,
		/** Null to have the device pick one from its own clock. */
		meal: isMeal(meal) ? meal : null
	};
	/** True from "Save as a meal" on Today, which fills the editor with what's logged there. */
	const fromToday = url.searchParams.get('from') === 'today' && at.meal !== null;
	/** Add food says which day and meal it's for, and Foods says nothing. */
	const fromAdd = !fromToday && (url.searchParams.has('day') || at.meal !== null);
	const query = new URLSearchParams({ day: at.day });
	if (at.meal) query.set('meal', at.meal);
	if (fromToday) query.set('from', 'today');
	return {
		...at,
		fromToday,
		/** Where closing, saving and deleting go. */
		back: fromToday
			? at.day === today
				? '/'
				: `/?day=${at.day}`
			: fromAdd
				? `/add?${query}`
				: '/foods?show=meals',
		/** Put after a form action's name, so that it goes back there too. */
		keep: fromToday || fromAdd ? `&${query}` : ''
	};
}
