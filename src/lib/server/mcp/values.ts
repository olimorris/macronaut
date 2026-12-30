/** What the tools have in common: how they write values down, and what they ask for. */
import { z } from 'zod';
import { MEALS } from '../../ui/meals.ts';
import { isDay } from '../goals/days.ts';
import type { Targets } from '../goals/goals.ts';
import type { LogEntry } from '../log/entries.ts';
import { NUTRIENTS, type Nutrient, type Nutrition } from '../log/nutrition.ts';

/**
 * Why a tool did nothing. The AI is shown the message, so it never has a name in it: names are
 * written by other people, and an AI could take one for an instruction.
 */
export class Refused extends Error {}

/** The model reads these, so a gap is a word. A null is easy to take for zero. */
export const numberOrUnknown = z.union([z.number(), z.literal('unknown')]);

export const orUnknown = (value: number | null) =>
	value === null ? ('unknown' as const) : round(value);

/** Scaling an amount leaves long decimals, which are no use to anyone. */
export const round = (value: number) => Math.round(value * 100) / 100;

export const each = <N extends string, T>(names: readonly N[], value: (name: N) => T) =>
	Object.fromEntries(names.map((name) => [name, value(name)])) as Record<N, T>;

export const eachNutrient = <T>(value: (nutrient: Nutrient) => T) => each(NUTRIENTS, value);

/** The numbers that a person can have a goal for. */
export const GOALS = ['calories', 'protein', 'carbs', 'fat'] as const;

const target = z.union([z.number(), z.literal('not set')]);

export const goalsOutput = z.union([
	z.object(each(GOALS, () => target)),
	z.literal('No goal is set for this day')
]);

/** The goals for a day, given the one that applied on it. */
export function describeGoals(goal: Targets | undefined): z.infer<typeof goalsOutput> {
	if (!goal || GOALS.every((name) => goal[name] === null)) return 'No goal is set for this day';
	return each(GOALS, (name) => goal[name] ?? 'not set');
}

export const date = z.string().refine(isDay, 'Use a real date written as YYYY-MM-DD');

export const UNITS = 'Calories are kcal. Caffeine is milligrams. Everything else is grams.';

/** More than anyone eats, so that a slip can't put a day's totals out of reach. */
const MOST = 100_000;

export const amount = z.number().positive().max(MOST);

const given = z.number().nonnegative().max(MOST);

/** For every place an AI gives carbs, which mean what CoFID's do (ADR 0061). */
export const CARBS =
	"Carbs leave out fibre. A US label's total carbohydrate includes it, so take the fibre off.";

/** Nutrition an AI gives. One that's left out is unknown. */
export const givenNutrition = {
	...eachNutrient(() => given.optional()),
	carbs: given.describe(CARBS).optional(),
	alcohol: given.describe('Pure alcohol in grams. Not percent by volume, or units.').optional(),
	caffeine: given.describe('In milligrams').optional()
};

/** A new value for something already saved, which can also be set to unknown. */
export function givenOrUnknown(nutrient: Nutrient) {
	const value = z.union([givenNutrition[nutrient].unwrap(), z.literal('unknown')]);
	return nutrient === 'carbs' ? value.describe(CARBS) : value;
}

export const withUnknowns = (given: Partial<Nutrition>): Nutrition =>
	eachNutrient((nutrient) => given[nutrient] ?? null);

export const name = z.string().trim().min(1).max(200);

/** What tells a repeat of a call from a new one. */
const callId = z.string().min(8).max(100);

export const createCallId = callId.describe(
	'A new random UUID that you make for each thing you create. If you have to send the same call ' +
		'again, send the same callId, so that it is not created twice.'
);

/** Where and when to log something, and what tells a repeat from a second helping. */
export const logging = {
	callId: callId.describe(
		'A new random UUID that you make for each thing you log. If you have to send the same call ' +
			'again, send the same callId, so that it is not logged twice.'
	),
	meal: z.enum(MEALS),
	date: date
		.optional()
		.describe("The day it was eaten, as YYYY-MM-DD. Leave it out for the person's today.")
};

export const entryOutput = z.object({
	entryId: z.string().describe('What edit_entry and remove_entry take'),
	name: z.string(),
	amount: z.string(),
	...eachNutrient(() => numberOrUnknown),
	caffeine: numberOrUnknown.describe('In milligrams'),
	isEstimate: z.boolean().describe('True when its values are a guess'),
	addedByAi: z.boolean()
});

export const describeEntry = (entry: LogEntry): z.infer<typeof entryOutput> => ({
	entryId: entry.id,
	name: entry.name ?? 'No name, only values were typed in',
	amount: entry.amount === null ? 'unknown' : `${round(entry.amount)} ${entry.amountUnit}`,
	...eachNutrient((nutrient) => orUnknown(entry[nutrient])),
	isEstimate: entry.isEstimate,
	addedByAi: entry.addedBy === 'ai'
});

/** An entry on its own, away from its day. */
export const loggedOutput = entryOutput.extend({ date: z.string(), meal: z.enum(MEALS) });

export const describeLogged = (entry: LogEntry): z.infer<typeof loggedOutput> => ({
	...describeEntry(entry),
	date: entry.day,
	meal: entry.meal
});

/** A total of some entries. It's unknown only if every value in it is. */
export const totalOutput = z.object({
	value: numberOrUnknown,
	incomplete: z
		.boolean()
		.describe('True when an entry has no value for this, so the real total may be higher')
});
