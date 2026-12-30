import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { addDays, countDays } from '../goals/days.ts';
import { goalForDay, type Targets } from '../goals/goals.ts';
import { todayFor } from '../goals/today.ts';
import { markedCompleteBetween } from '../log/complete.ts';
import { entriesBetween, type LogEntry } from '../log/entries.ts';
import { mostLogged } from '../log/foods.ts';
import { total } from '../log/nutrition.ts';
import {
	date,
	describeGoals,
	each,
	GOALS,
	goalsOutput,
	numberOrUnknown,
	round,
	totalOutput,
	UNITS
} from './values.ts';

/** How many of the most-logged foods it lists. */
const MAX_LISTED_FOODS = 10;

/** How many days it lists. Any calendar month fits. */
const MAX_LISTED_DAYS = 31;

export const summaryInput = z
	.object({
		from: date.describe('The first day, as YYYY-MM-DD'),
		to: date.describe('The last day, as YYYY-MM-DD. It is included.')
	})
	.refine(({ from, to }) => from <= to, '`from` has to be on or before `to`');

const count = z.number().int();

const NOTHING = 'Nothing is logged on the counted days of this period';
const NONE_MARKED = 'No logged day in this period is marked complete';

const figuresOutput = z.object({
	days: count.describe('How many days these figures cover'),
	averagePerDay: z.union([
		z.object(
			each(GOALS, () =>
				z.object({
					value: numberOrUnknown,
					incomplete: z
						.boolean()
						.describe(
							'True when some entries have no value for this, so the real average may be higher'
						)
				})
			)
		),
		z.literal(NOTHING)
	]),
	daysAgainstGoal: z
		.object(
			each(GOALS, () =>
				z.object({
					over: count,
					under: count,
					exactlyOn: count,
					cannotTell: count.describe('The total is incomplete, and what is known is not over goal'),
					noGoal: count
				})
			)
		)
		.describe('How many of these days were over or under the goal that applied on that day')
});

export const summaryOutput = z.object({
	from: z.string(),
	to: z.string(),
	units: z.string(),
	days: z
		.object({
			counted: count.describe(
				"Days in the period before today, and today too once it's marked complete. Everything " +
					'below is about these.'
			),
			logged: count,
			nothingLogged: count.describe('Left out of the list, the averages and the goal counts')
		})
		.describe('Later days are not counted here, and nor is today until it is marked complete'),
	latestLoggedDays: z
		.array(
			z.object({
				date: z.string(),
				...each(GOALS, () => totalOutput),
				goals: goalsOutput.describe('The goals that applied on this day'),
				markedComplete: z
					.boolean()
					.describe('True when the person said they had finished logging this day')
			})
		)
		.describe(`The most recent logged days, up to ${MAX_LISTED_DAYS}, oldest first`),
	figuresForAllLoggedDays: figuresOutput.describe('For every logged day, marked complete or not'),
	figuresForMarkedCompleteDays: z
		.union([figuresOutput, z.literal(NONE_MARKED)])
		.describe('The same, for only the logged days that the person marked complete'),
	macroSplit: z
		.object({
			proteinPercent: numberOrUnknown,
			carbsPercent: numberOrUnknown,
			fatPercent: numberOrUnknown,
			alcoholPercent: numberOrUnknown.describe(
				'Counts only the entries that give their alcohol, so the real share may be higher. ' +
					'Unknown when none of them does.'
			),
			incomplete: z
				.boolean()
				.describe(
					'True when some entries were left out, because their protein, carbs or fat is unknown'
				)
		})
		.describe('What share of the calories from protein, carbs, fat and alcohol comes from each'),
	mostLogged: z
		.array(z.object({ foodId: z.string(), name: z.string(), times: count }))
		.describe('Counts today too. Estimates and typed-in values are not counted.'),
	today: z
		.object({
			date: z.string(),
			totals: z.object(each(GOALS, () => totalOutput))
		})
		.optional()
		.describe(
			'Today so far, when the period includes it and it is not marked complete. It is kept apart ' +
				'from everything above except the most-logged foods.'
		),
	notes: z.array(z.string())
});

export type Summary = z.infer<typeof summaryOutput>;

/** Sums up a person's log over a period. The caller says whose, and it never comes from the app. */
export function readSummary(
	db: Db,
	userId: number,
	{ from, to }: z.infer<typeof summaryInput>
): Summary {
	const { today } = todayFor(db, userId);
	const lastBeforeToday = to < today ? to : addDays(today, -1);
	const upToToday = to < today ? to : today;

	const all = entriesBetween(db, userId, from, upToToday);
	const marked = markedCompleteBetween(db, userId, from, upToToday);
	const hasToday = from <= today && today <= to;
	const todayApart = hasToday && !marked.has(today);

	const counted = todayApart ? all.filter((entry) => entry.day !== today) : all;
	const dayCount = countDays(from, lastBeforeToday) + (hasToday && !todayApart ? 1 : 0);
	const days = [...Map.groupBy(counted, (entry) => entry.day)]
		.map(([day, entries]) => ({
			day,
			entries,
			goal: goalForDay(db, userId, day),
			markedComplete: marked.has(day)
		}))
		.sort((a, b) => (a.day < b.day ? -1 : 1));
	const markedDays = days.filter(({ markedComplete }) => markedComplete);

	const notes = [];
	if (from > today) notes.push('This period has not started yet.');
	else if (to > today) notes.push('Days after today are left out.');
	if (todayApart) {
		notes.push(
			'Today is not marked complete, so it is given apart, and left out of the averages and the ' +
				'goal counts.'
		);
	}
	const unlisted = days.length - MAX_LISTED_DAYS;
	if (unlisted > 0) {
		notes.push(
			`Only the most recent ${MAX_LISTED_DAYS} logged days are listed. The averages and counts also ` +
				`cover the earlier ones, and this many were left out of the list: ${unlisted}.`
		);
	}
	const incomplete = GOALS.filter((name) => totalOf(counted, name).incomplete);
	if (incomplete.length > 0) {
		notes.push(
			'These averages for all logged days are incomplete, because some entries have no value: ' +
				`${incomplete.join(', ')}.`
		);
	}

	return {
		from,
		to,
		units: UNITS,
		days: { counted: dayCount, logged: days.length, nothingLogged: dayCount - days.length },
		latestLoggedDays: days
			.slice(-MAX_LISTED_DAYS)
			.map(({ day, entries, goal, markedComplete }) => ({
				date: day,
				...each(GOALS, (nutrient) => totalOf(entries, nutrient)),
				goals: describeGoals(goal),
				markedComplete
			})),
		figuresForAllLoggedDays: figuresFor(days),
		figuresForMarkedCompleteDays: markedDays.length > 0 ? figuresFor(markedDays) : NONE_MARKED,
		macroSplit: macroSplit(counted),
		mostLogged: mostLogged(all)
			.slice(0, MAX_LISTED_FOODS)
			.map(({ source, foodId, name, times }) => ({
				foodId: `${source}-${foodId}`,
				name: name ?? 'unknown',
				times
			})),
		...(todayApart && {
			today: {
				date: today,
				totals: each(GOALS, (nutrient) =>
					totalOf(
						all.filter((entry) => entry.day === today),
						nutrient
					)
				)
			}
		}),
		notes
	};
}

type Goal = (typeof GOALS)[number];

interface LoggedDay {
	entries: LogEntry[];
	goal: Targets | undefined;
}

/** The averages and goal counts for some logged days. */
function figuresFor(days: LoggedDay[]): z.infer<typeof figuresOutput> {
	const entries = days.flatMap((day) => day.entries);
	const daysAgainstGoal = each(GOALS, () => ({
		over: 0,
		under: 0,
		exactlyOn: 0,
		cannotTell: 0,
		noGoal: 0
	}));
	for (const { entries, goal } of days) {
		for (const nutrient of GOALS) {
			daysAgainstGoal[nutrient][verdict(entries, nutrient, goal?.[nutrient] ?? null)]++;
		}
	}
	if (days.length === 0) return { days: 0, averagePerDay: NOTHING, daysAgainstGoal };

	const averagePerDay = each(GOALS, (nutrient) => {
		const { value, incomplete } = totalOf(entries, nutrient);
		return { value: value === 'unknown' ? value : round(value / days.length), incomplete };
	});
	return { days: days.length, averagePerDay, daysAgainstGoal };
}

/** Unknown only if every value is. */
function totalOf(entries: LogEntry[], nutrient: Goal) {
	const { value, incomplete } = total(entries, nutrient);
	const allUnknown = incomplete && entries.every((entry) => entry[nutrient] === null);
	return { value: allUnknown ? ('unknown' as const) : round(value), incomplete };
}

function verdict(entries: LogEntry[], nutrient: Goal, goal: number | null) {
	if (goal === null) return 'noGoal';
	const { value, incomplete } = total(entries, nutrient);
	// Rounded as they're shown, or adding up decimals could miss a goal that was met exactly.
	const [eaten, target] = [round(value), round(goal)];
	if (eaten > target) return 'over';
	// The unknown part could take it to any number from here up.
	if (incomplete) return 'cannotTell';
	return eaten < target ? 'under' : 'exactlyOn';
}

/**
 * Only from entries with all three macros. Using what's known of the others would count their
 * unknown macros as zero, and make the rest look bigger. Most foods don't give their alcohol, so an
 * entry without it still counts, and adds none.
 */
function macroSplit(entries: LogEntry[]): Summary['macroSplit'] {
	const whole = entries.filter(
		({ protein, carbs, fat }) => protein !== null && carbs !== null && fat !== null
	);
	const protein = total(whole, 'protein').value * 4;
	const carbs = total(whole, 'carbs').value * 4;
	const fat = total(whole, 'fat').value * 9;
	const alcohol = total(whole, 'alcohol').value * 7;
	const alcoholKnown = whole.some((entry) => entry.alcohol !== null);
	const sum = protein + carbs + fat + alcohol;
	const share = (calories: number) =>
		sum > 0 ? Math.round((calories * 1000) / sum) / 10 : ('unknown' as const);
	return {
		proteinPercent: share(protein),
		carbsPercent: share(carbs),
		fatPercent: share(fat),
		alcoholPercent: alcoholKnown ? share(alcohol) : 'unknown',
		incomplete: whole.length < entries.length
	};
}
