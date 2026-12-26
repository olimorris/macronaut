import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { goalForDay } from '../goals/goals.ts';
import { todayFor } from '../goals/today.ts';
import { entriesForDay, type LogEntry } from '../log/entries.ts';
import { NUTRIENTS, RARELY_GIVEN, total } from '../log/nutrition.ts';
import {
	date,
	describeEntry,
	describeGoals,
	eachNutrient,
	entryOutput,
	goalsOutput,
	round,
	totalOutput,
	UNITS
} from './values.ts';

export const dayInput = z.object({
	date: date
		.optional()
		.describe("The day to read, as YYYY-MM-DD. Leave it out for the person's today.")
});

export const dayOutput = z.object({
	date: z.string().describe('The day this covers'),
	isToday: z.boolean(),
	units: z.string(),
	meals: z.object({
		breakfast: z.array(entryOutput),
		lunch: z.array(entryOutput),
		dinner: z.array(entryOutput),
		snacks: z.array(entryOutput)
	}),
	totals: z.object(eachNutrient(() => totalOutput)),
	goals: goalsOutput,
	notes: z.array(z.string())
});

export type Day = z.infer<typeof dayOutput>;

/** One day of a person's log. The caller says whose, and it never comes from the app. */
export function readDay(db: Db, userId: number, date?: string): Day {
	const { today } = todayFor(db, userId);
	const day = date ?? today;
	const entries = entriesForDay(db, userId, day);
	const meal = (name: LogEntry['meal']) =>
		entries.filter((entry) => entry.meal === name).map(describeEntry);

	const totals = eachNutrient((nutrient) => {
		const { value, incomplete } = total(entries, nutrient);
		const allUnknown = incomplete && entries.every((entry) => entry[nutrient] === null);
		return { value: allUnknown ? ('unknown' as const) : round(value), incomplete };
	});

	const notes = [];
	if (entries.length === 0) notes.push('Nothing is logged for this day.');
	// Most foods give neither alcohol nor caffeine, so a note about them would be on every day.
	const quiet: readonly string[] = RARELY_GIVEN;
	const incomplete = NUTRIENTS.filter(
		(nutrient) => totals[nutrient].incomplete && !quiet.includes(nutrient)
	);
	if (incomplete.length > 0) {
		notes.push(
			`These totals are incomplete, because some entries have no value: ${incomplete.join(', ')}.`
		);
	}

	return {
		date: day,
		isToday: day === today,
		units: UNITS,
		meals: {
			breakfast: meal('breakfast'),
			lunch: meal('lunch'),
			dinner: meal('dinner'),
			snacks: meal('snacks')
		},
		totals,
		goals: describeGoals(goalForDay(db, userId, day)),
		notes
	};
}
