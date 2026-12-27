import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { goalForDay, setGoal } from '../goals/goals.ts';
import { todayFor } from '../goals/today.ts';
import {
	describeGoals,
	each,
	givenNutrition,
	GOALS,
	goalsOutput,
	Refused,
	UNITS
} from './values.ts';

export const goalsInput = z.strictObject(each(GOALS, (goal) => givenNutrition[goal]));

export const setGoalsOutput = z.object({
	from: z.string().describe('The first day the new goals apply to'),
	units: z.string(),
	before: goalsOutput,
	after: goalsOutput
});

/** Sets the goals it's given from the person's today, and keeps the others. */
export function setGoals(
	db: Db,
	userId: number,
	given: z.infer<typeof goalsInput>
): z.infer<typeof setGoalsOutput> {
	if (GOALS.every((goal) => given[goal] === undefined)) {
		throw new Refused('Nothing was changed. Give at least one goal.');
	}
	const { today } = todayFor(db, userId);
	const current = goalForDay(db, userId, today);
	setGoal(
		db,
		userId,
		today,
		each(GOALS, (goal) => given[goal] ?? current?.[goal] ?? null)
	);
	return {
		from: today,
		units: UNITS,
		before: describeGoals(current),
		after: describeGoals(goalForDay(db, userId, today))
	};
}
