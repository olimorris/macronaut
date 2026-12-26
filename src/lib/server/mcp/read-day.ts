import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { isDay } from '../goals/days.ts';
import { goalForDay } from '../goals/goals.ts';
import { todayFor } from '../goals/today.ts';
import { entriesForDay, type LogEntry } from '../log/entries.ts';
import { NUTRIENTS, total, type Nutrient } from '../log/nutrition.ts';

export const dayInput = z.object({
	date: z
		.string()
		.refine(isDay, 'Use a real date written as YYYY-MM-DD')
		.optional()
		.describe("The day to read, as YYYY-MM-DD. Leave it out for the person's today.")
});

/** The model reads these, so a gap is a word. A null is easy to take for zero. */
const known = z.union([z.number(), z.literal('unknown')]);
const target = z.union([z.number(), z.literal('not set')]);

const forEachNutrient = <T extends z.ZodType>(value: T) =>
	z.object(Object.fromEntries(NUTRIENTS.map((name) => [name, value])) as Record<Nutrient, T>);

const entry = forEachNutrient(known).extend({
	name: z.string(),
	amount: z.string(),
	isEstimate: z.boolean()
});

export const dayOutput = z.object({
	date: z.string().describe('The day this covers'),
	isToday: z.boolean(),
	units: z.string(),
	meals: z.object({
		breakfast: z.array(entry),
		lunch: z.array(entry),
		dinner: z.array(entry),
		snacks: z.array(entry)
	}),
	totals: forEachNutrient(
		z.object({
			value: known,
			incomplete: z
				.boolean()
				.describe('True when an entry has no value for this, so the real total may be higher')
		})
	),
	goals: z.union([
		z.object({ calories: target, protein: target, carbs: target, fat: target }),
		z.literal('No goal is set for this day')
	]),
	notes: z.array(z.string())
});

export type Day = z.infer<typeof dayOutput>;

/** One day of a person's log. The caller says whose, and it never comes from the app. */
export function readDay(db: Db, userId: number, date?: string): Day {
	const { today } = todayFor(db, userId);
	const day = date ?? today;
	const entries = entriesForDay(db, userId, day);
	const meal = (name: LogEntry['meal']) =>
		entries.filter((entry) => entry.meal === name).map(describe);

	const totals = eachNutrient((nutrient) => {
		const { value, incomplete } = total(entries, nutrient);
		const allUnknown = incomplete && entries.every((entry) => entry[nutrient] === null);
		return { value: allUnknown ? ('unknown' as const) : round(value), incomplete };
	});

	const notes = [];
	if (entries.length === 0) notes.push('Nothing is logged for this day.');
	const incomplete = NUTRIENTS.filter((nutrient) => totals[nutrient].incomplete);
	if (incomplete.length > 0) {
		notes.push(
			`These totals are incomplete, because some entries have no value: ${incomplete.join(', ')}.`
		);
	}

	return {
		date: day,
		isToday: day === today,
		units: 'Calories are kcal. Everything else is grams.',
		meals: {
			breakfast: meal('breakfast'),
			lunch: meal('lunch'),
			dinner: meal('dinner'),
			snacks: meal('snacks')
		},
		totals,
		goals: goalsFor(db, userId, day),
		notes
	};
}

function describe(entry: LogEntry) {
	return {
		name: entry.name ?? 'No name, only values were typed in',
		amount: entry.amount === null ? 'unknown' : `${round(entry.amount)} ${entry.amountUnit}`,
		...eachNutrient((nutrient) => {
			const value = entry[nutrient];
			return value === null ? ('unknown' as const) : round(value);
		}),
		isEstimate: entry.isEstimate
	};
}

function goalsFor(db: Db, userId: number, day: string): Day['goals'] {
	const goal = goalForDay(db, userId, day);
	const { calories = null, protein = null, carbs = null, fat = null } = goal ?? {};
	if ([calories, protein, carbs, fat].every((value) => value === null)) {
		return 'No goal is set for this day';
	}
	return {
		calories: calories ?? 'not set',
		protein: protein ?? 'not set',
		carbs: carbs ?? 'not set',
		fat: fat ?? 'not set'
	};
}

const eachNutrient = <T>(value: (nutrient: Nutrient) => T) =>
	Object.fromEntries(NUTRIENTS.map((name) => [name, value(name)])) as Record<Nutrient, T>;

/** Scaling an amount leaves long decimals, which are no use to anyone. */
const round = (value: number) => Math.round(value * 100) / 100;
