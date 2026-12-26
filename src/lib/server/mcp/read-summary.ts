import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { addDays, countDays } from '../goals/days.ts';
import { goalForDay } from '../goals/goals.ts';
import { todayFor } from '../goals/today.ts';
import { entriesBetween, type LogEntry } from '../log/entries.ts';
import { mostLogged } from '../log/foods.ts';
import { total } from '../log/nutrition.ts';
import { date, each, GOALS, known, round, totalOutput, UNITS } from './values.ts';

/** How many of the most-logged foods it lists. */
const MOST_LOGGED = 10;

export const summaryInput = z
	.object({
		from: date.describe('The first day, as YYYY-MM-DD'),
		to: date.describe('The last day, as YYYY-MM-DD. It is included.')
	})
	.refine(({ from, to }) => from <= to, '`from` has to be on or before `to`');

const count = z.number().int();

const NOTHING = 'Nothing is logged on the finished days of this period';

export const summaryOutput = z.object({
	from: z.string(),
	to: z.string(),
	units: z.string(),
	days: z
		.object({
			finished: count.describe('Days in the period before today. Everything below is about these.'),
			logged: count,
			nothingLogged: count.describe('Left out of the averages and the goal counts')
		})
		.describe('Today and later days are not counted here'),
	averagePerLoggedDay: z.union([
		z.object(
			each(GOALS, () =>
				z.object({
					value: known,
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
		.describe('How many logged days were over or under the goal that applied on that day'),
	macroSplit: z
		.object({
			proteinPercent: known,
			carbsPercent: known,
			fatPercent: known,
			incomplete: z
				.boolean()
				.describe('True when some entries were left out, because one of their macros is unknown')
		})
		.describe("Each macro's share of the calories that come from macros"),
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
			'Today so far, when the period includes it. It is not finished, so it is kept apart.'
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
	const lastFinished = to < today ? to : addDays(today, -1);
	const upToToday = to < today ? to : today;

	const all = entriesBetween(db, userId, from, upToToday);
	const finished = all.filter((entry) => entry.day !== today);
	const days = Map.groupBy(finished, (entry) => entry.day);
	const finishedDays = countDays(from, lastFinished);

	const averages = each(GOALS, (nutrient) => {
		const { value, incomplete } = totalOf(finished, nutrient);
		return { value: value === 'unknown' ? value : round(value / days.size), incomplete };
	});

	const against = each(GOALS, () => ({
		over: 0,
		under: 0,
		exactlyOn: 0,
		cannotTell: 0,
		noGoal: 0
	}));
	for (const [day, entries] of days) {
		const goal = goalForDay(db, userId, day);
		for (const nutrient of GOALS) {
			against[nutrient][verdict(entries, nutrient, goal?.[nutrient] ?? null)]++;
		}
	}

	const notes = [];
	if (from > today) notes.push('This period has not started yet.');
	else if (to > today) notes.push('Days after today are left out.');
	if (from <= today && today <= to) {
		notes.push('Today is not finished, so it is left out of the averages and the goal counts.');
	}
	const incomplete = days.size > 0 ? GOALS.filter((name) => averages[name].incomplete) : [];
	if (incomplete.length > 0) {
		notes.push(
			`These averages are incomplete, because some entries have no value: ${incomplete.join(', ')}.`
		);
	}

	return {
		from,
		to,
		units: UNITS,
		days: {
			finished: finishedDays,
			logged: days.size,
			nothingLogged: finishedDays - days.size
		},
		averagePerLoggedDay: days.size > 0 ? averages : NOTHING,
		daysAgainstGoal: against,
		macroSplit: macroSplit(finished),
		mostLogged: mostLogged(all)
			.slice(0, MOST_LOGGED)
			.map(({ source, foodId, name, times }) => ({
				foodId: `${source}-${foodId}`,
				name: name ?? 'unknown',
				times
			})),
		...(from <= today &&
			today <= to && {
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
 * unknown macros as zero, and make the rest look bigger.
 */
function macroSplit(entries: LogEntry[]): Summary['macroSplit'] {
	const whole = entries.filter(
		({ protein, carbs, fat }) => protein !== null && carbs !== null && fat !== null
	);
	const protein = total(whole, 'protein').value * 4;
	const carbs = total(whole, 'carbs').value * 4;
	const fat = total(whole, 'fat').value * 9;
	const sum = protein + carbs + fat;
	const share = (calories: number) =>
		sum > 0 ? Math.round((calories * 1000) / sum) / 10 : ('unknown' as const);
	return {
		proteinPercent: share(protein),
		carbsPercent: share(carbs),
		fatPercent: share(fat),
		incomplete: whole.length < entries.length
	};
}
