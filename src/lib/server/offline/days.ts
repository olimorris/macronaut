import { addDays } from '#lib/server/goals/days.ts';
import { goalForDay } from '#lib/server/goals/goals.ts';
import { mainNumber } from '#lib/server/goals/preferences.ts';
import type { todayFor } from '#lib/server/goals/today.ts';
import type { Db } from '#lib/server/db/index.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import { isMarkedComplete } from '#lib/server/log/complete.ts';
import { entriesBetween, entriesForDay, type LogEntry } from '#lib/server/log/entries.ts';
import { total, totals } from '#lib/server/log/nutrition.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import { latestWeight } from '#lib/server/weight/weights.ts';
import { MEAL_LABELS, MEALS } from '#lib/ui/meals.ts';

/**
 * Everything the Today screen shows for a day. Devices keep copies of this, so raise `FORMAT` in
 * `src/lib/offline/format.ts` when its shape or meaning changes.
 */
export function loadDay(
	db: Db,
	userId: number,
	day: string,
	{ today, timeZone }: ReturnType<typeof todayFor>
) {
	const entries = entriesForDay(db, userId, day);
	const dayBefore = entriesForDay(db, userId, addDays(day, -1));
	const goal = goalForDay(db, userId, day);
	const weight = latestWeight(db, userId);
	const targets = {
		calories: goal?.calories ?? null,
		protein: goal?.protein ?? null,
		carbs: goal?.carbs ?? null,
		fat: goal?.fat ?? null
	};
	const todayMarkedComplete = isMarkedComplete(db, userId, today);

	return {
		today,
		timeZone,
		day,
		previous: addDays(day, -1),
		next: addDays(day, 1),
		/** The person said that everything is logged. Totals can still be `incomplete`. */
		markedComplete: day === today ? todayMarkedComplete : isMarkedComplete(db, userId, day),
		/** The same for today, whichever day this is, because the chart's average needs it. */
		todayMarkedComplete,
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
		...lastWeek(entriesBetween(db, userId, addDays(today, -6), today), today, todayMarkedComplete),
		/** The latest of all, whichever day this is. */
		weight: weight ? { kg: weight.kg, day: weight.day, time: weight.time } : null,
		weightUnit: weightUnit(db, userId),
		/** Days that devices saved before this was added don't have it, and read as grams. */
		foodUnit: foodUnit(db, userId)
	};
}

export type DayData = ReturnType<typeof loadDay>;

/** The seven days ending today, for a device to keep. */
export const loadLastWeek = (db: Db, userId: number, now: ReturnType<typeof todayFor>) =>
	Array.from({ length: 7 }, (_, index) => loadDay(db, userId, addDays(now.today, index - 6), now));

const row = ({
	id,
	name,
	amount,
	amountUnit,
	calories,
	protein,
	carbs,
	fat,
	addedBy,
	isEstimate
}: LogEntry) => ({
	id,
	name,
	amount,
	amountUnit,
	calories,
	protein,
	carbs,
	fat,
	addedByAi: addedBy === 'ai',
	isEstimate
});

/**
 * The chart's seven days, and the average of those with something logged. Today only counts once
 * it's marked complete.
 */
function lastWeek(entries: LogEntry[], today: string, todayMarkedComplete: boolean) {
	const week = Array.from({ length: 7 }, (_, index) => {
		const day = addDays(today, index - 6);
		const eaten = entries.filter((entry) => entry.day === day);
		const { value, incomplete } = total(eaten, 'calories');
		return { day, calories: value, incomplete, logged: eaten.length > 0 };
	});

	const counted = week.filter((day) => day.logged && (day.day !== today || todayMarkedComplete));
	const average = counted.length
		? {
				calories: counted.reduce((sum, day) => sum + day.calories, 0) / counted.length,
				incomplete: counted.some((day) => day.incomplete)
			}
		: null;

	return { week, average };
}
