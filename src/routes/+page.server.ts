import { goalForDay } from '#lib/server/goals/goals.ts';
import { addDays, isDay } from '#lib/server/goals/days.ts';
import { mainNumber } from '#lib/server/goals/preferences.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { getDb } from '#lib/server/db/index.ts';
import { entriesBetween, entriesForDay, type LogEntry } from '#lib/server/log/entries.ts';
import { total, totals } from '#lib/server/log/nutrition.ts';
import { MEAL_LABELS, MEALS } from '#lib/ui/meals.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const { today, timeZone } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));

	const asked = url.searchParams.get('day');
	const day = asked && isDay(asked) ? asked : today;

	const entries = entriesForDay(db, userId, day);
	const dayBefore = entriesForDay(db, userId, addDays(day, -1));
	const goal = goalForDay(db, userId, day);
	const targets = {
		calories: goal?.calories ?? null,
		protein: goal?.protein ?? null,
		carbs: goal?.carbs ?? null,
		fat: goal?.fat ?? null
	};

	return {
		today,
		timeZone,
		day,
		previous: addDays(day, -1),
		next: addDays(day, 1),
		showEaten: mainNumber(db, userId) === 'eaten',
		targets,
		hasGoal: Object.values(targets).some((target) => target !== null),
		totals: totals(entries),
		meals: MEALS.map((meal) => {
			const eaten = entries.filter((entry) => entry.meal === meal);
			return {
				meal,
				label: MEAL_LABELS[meal],
				calories: total(eaten, 'calories'),
				entries: eaten.map(row),
				/** What "Copy yesterday" would copy. Only an empty meal offers it. */
				copy:
					eaten.length === 0
						? dayBefore.filter((entry) => entry.meal === meal).map((entry) => entry.id)
						: []
			};
		}),
		...lastWeek(entriesBetween(db, userId, addDays(today, -6), today), today)
	};
};

const row = ({ id, name, amount, amountUnit, calories, protein, carbs, fat }: LogEntry) => ({
	id,
	name,
	amount,
	amountUnit,
	calories,
	protein,
	carbs,
	fat
});

/** The chart's seven days, and the average of those before today that have something logged. */
function lastWeek(entries: LogEntry[], today: string) {
	const week = Array.from({ length: 7 }, (_, index) => {
		const day = addDays(today, index - 6);
		const eaten = entries.filter((entry) => entry.day === day);
		const { value, incomplete } = total(eaten, 'calories');
		return { day, calories: value, incomplete, logged: eaten.length > 0 };
	});

	const counted = week.filter((day) => day.logged && day.day !== today);
	const average = counted.length
		? {
				calories: counted.reduce((sum, day) => sum + day.calories, 0) / counted.length,
				incomplete: counted.some((day) => day.incomplete)
			}
		: null;

	return { week, average };
}
