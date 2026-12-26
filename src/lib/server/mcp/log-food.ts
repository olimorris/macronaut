/** Adding to the log: a known food, a saved meal or an estimate. See ADRs 0022 and 0027. */
import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { foodFinder } from '../foods/search.ts';
import { todayFor } from '../goals/today.ts';
import { callEntryId, entriesFromCall } from '../log/calls.ts';
import { addLogEntry, type LogEntry } from '../log/entries.ts';
import { eaten } from '../log/foods.ts';
import { findMeal, logMeal } from '../meals/index.ts';
import { noneFitCode } from './none-fit.ts';
import { creditFor, findMatches, matchesOutput } from './search-foods.ts';
import {
	amount,
	describeLogged,
	givenNutrition,
	loggedOutput,
	logging,
	name,
	Refused,
	withUnknowns
} from './values.ts';

// Strict, so that values sent with a known food are refused. Dropping them would look like success.
export const logFoodInput = z.strictObject({
	...logging,
	id: z.string().describe('The ID of a food, recipe or saved meal, from search_foods'),
	amount: amount
		.optional()
		.describe(
			"How much was eaten, in the food's unit. Needed for a food or recipe. Leave it out for a " +
				'saved meal, which has its own amounts.'
		)
});

export const estimateInput = z.strictObject({
	...logging,
	name: name.describe('What was eaten, in a few words'),
	amount: z
		.strictObject({ value: amount, unit: z.enum(['g', 'ml']) })
		.optional()
		.describe('How much you think it was, if you can tell'),
	...givenNutrition,
	calories: givenNutrition.calories
		.unwrap()
		.describe('For all of what was eaten, not per 100, and so are the other values'),
	noneFitCode: z
		.string()
		.max(100)
		.optional()
		.describe(
			'Leave it out at first. If matches come back and none of them is what was eaten, send the ' +
				'call again with the noneFitCode that came with them. It only works for the same name.'
		)
});

export const logOutput = z.object({
	result: z.enum(['logged', 'already logged']),
	entries: z.array(loggedOutput),
	notes: z.array(z.string())
});

export const estimateOutput = z.object({
	...logOutput.shape,
	result: z.enum(['logged', 'already logged', 'not logged, because these match']),
	matches: z.object(matchesOutput).optional(),
	noneFitCode: z
		.string()
		.optional()
		.describe('Send this back only if none of the matches is what was eaten')
});

type Logged = z.infer<typeof logOutput>;

export function logFood(
	db: Db,
	userId: number,
	{ callId, id, amount, meal, date }: z.infer<typeof logFoodInput>
): Logged {
	const earlier = alreadyLogged(db, userId, callId);
	if (earlier) return earlier;

	const [, source, number] = /^(cofid|off|created|recipe|meal)-(\d{1,15})$/.exec(id) ?? [];
	const day = date ?? todayFor(db, userId).today;
	const to = { day, meal, addedBy: 'ai' } as const;

	if (source === 'meal') {
		if (amount !== undefined) {
			throw new Refused('A saved meal has its own amounts. Leave the amount out.');
		}
		const saved = findMeal(db, userId, Number(number));
		if (!saved) throw new Refused('There is no saved meal with this ID. Use search_foods.');
		if (saved.items.some((item) => item.kind === 'food' && !item.food)) {
			throw new Refused('A food in this saved meal no longer exists, so it cannot be logged.');
		}
		const entries = saved.items.map((item, place) => ({
			id: callEntryId(userId, callId, place),
			from: item.id
		}));
		const problem = logMeal(db, userId, { ...to, savedId: saved.id, entries });
		if (problem) throw new Refused('This saved meal could not be logged. Search for it again.');
		return logged(db, userId, callId, entries.length);
	}

	const food = source && foodFinder(db, userId)(source, Number(number));
	if (!food) throw new Refused('There is no food with this ID. Use search_foods to find one.');
	if (amount === undefined) throw new Refused("Give an amount, in the food's unit.");
	addLogEntry(db, {
		id: callEntryId(userId, callId, 0),
		userId,
		...to,
		isEstimate: false,
		...eaten(food, amount)
	});
	return logged(db, userId, callId, 1);
}

/**
 * If a food, recipe or saved meal has a name like this one, it saves nothing until it's sent the code
 * that came with those matches.
 */
export function logEstimate(
	db: Db,
	userId: number,
	{
		callId,
		name,
		amount,
		meal,
		date,
		noneFitCode: sentCode,
		...given
	}: z.infer<typeof estimateInput>
): z.infer<typeof estimateOutput> {
	const earlier = alreadyLogged(db, userId, callId);
	if (earlier) return earlier;

	const matches = findMatches(db, userId, name);
	const matched = matches.foods.length > 0 || matches.savedMeals.length > 0;
	const code = noneFitCode(userId, name, matches);
	if (matched && sentCode !== code) {
		return {
			result: 'not logged, because these match',
			entries: [],
			matches,
			noneFitCode: code,
			notes: [
				'Nothing was saved. If one of the matches is what was eaten, log it with log_food. Only ' +
					'if none of them is, send the same estimate again with this noneFitCode.',
				...creditFor(matches)
			]
		};
	}

	addLogEntry(db, {
		id: callEntryId(userId, callId, 0),
		userId,
		day: date ?? todayFor(db, userId).today,
		meal,
		addedBy: 'ai',
		isEstimate: true,
		name,
		amount: amount?.value ?? null,
		amountUnit: amount?.unit ?? null,
		...withUnknowns(given)
	});
	return logged(db, userId, callId, 1);
}

function alreadyLogged(db: Db, userId: number, callId: string): Logged | undefined {
	const entries = entriesFromCall(db, userId, callId);
	if (entries.length === 0) return;
	return {
		result: 'already logged',
		entries: entries.map(describeLogged),
		notes: [
			'A call with this callId was already logged, so nothing was added. If this is something ' +
				'else, or a second helping, send it with a new callId.'
		]
	};
}

function logged(db: Db, userId: number, callId: string, count: number): Logged {
	const entries: LogEntry[] = entriesFromCall(db, userId, callId);
	// The log ignores an entry whose ID is taken, even by someone else, so this looks for it.
	if (entries.length !== count) throw new Refused('It was not logged. Try a new callId.');
	return { result: 'logged', entries: entries.map(describeLogged), notes: [] };
}
