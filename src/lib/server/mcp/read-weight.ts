import { z } from 'zod';
import { parseNumber } from '../../ui/format.ts';
import { toKg, weightFields, weightText, type WeightUnit } from '../../ui/weight.ts';
import type { Db } from '../db/index.ts';
import { weightUnit } from '../weight/unit.ts';
import { latestWeight, weightsBetween, type Weight } from '../weight/weights.ts';
import { date } from './values.ts';

export const weightInput = z
	.object({
		from: date.optional().describe('The first day, as YYYY-MM-DD'),
		to: date.optional().describe('The last day, as YYYY-MM-DD. It is included.')
	})
	.refine(
		({ from, to }) => (from === undefined) === (to === undefined),
		'Give both `from` and `to`, or leave both out for the latest weight'
	)
	.refine(({ from, to }) => !from || !to || from <= to, '`from` has to be on or before `to`');

const weightOutputEntry = z.object({
	date: z.string(),
	time: z.string().describe("When it was taken, in the person's own time"),
	weight: z.string()
});

export const weightOutput = z.object({
	unit: z.string().describe('The unit this person picked. Every weight and change here is in it.'),
	latest: weightOutputEntry
		.optional()
		.describe('Their latest weight. Only given when no dates were asked for.'),
	period: z
		.object({
			from: z.string(),
			to: z.string(),
			weights: z.array(weightOutputEntry).describe('Oldest first. A day can have more than one.'),
			first: weightOutputEntry.optional(),
			last: weightOutputEntry.optional(),
			change: z
				.string()
				.optional()
				.describe(
					'From the first weight to the last, such as "down 1.2 kg". Left out when there are not enough weights to show one.'
				)
		})
		.optional()
		.describe('Only given when dates were asked for'),
	notes: z.array(z.string())
});

export type WeightReading = z.infer<typeof weightOutput>;

const UNIT_NAMES: Record<WeightUnit, string> = {
	kg: 'kilograms (kg)',
	lb: 'pounds (lb)',
	st: 'stone and pounds (st and lb)'
};

/** Reads a person's weights. The caller says whose, and it never comes from the app. */
export function readWeight(
	db: Db,
	userId: number,
	{ from, to }: z.infer<typeof weightInput>
): WeightReading {
	const picked = weightUnit(db, userId);
	const unit = UNIT_NAMES[picked];
	const describe = ({ day, time, kg }: Weight) => ({
		date: day,
		time,
		weight: weightText(kg, picked)
	});

	if (from === undefined || to === undefined) {
		const latest = latestWeight(db, userId);
		if (!latest) return { unit, notes: ['This person has not recorded any weights.'] };
		return { unit, latest: describe(latest), notes: [] };
	}

	const found = weightsBetween(db, userId, from, to).reverse();
	const weights = found.map(describe);
	if (found.length < 2) {
		const note =
			found.length === 0
				? 'No weights were recorded in this period.'
				: 'Only one weight was recorded in this period, so there are not enough to show a change.';
		return { unit, period: { from, to, weights }, notes: [note] };
	}
	return {
		unit,
		period: {
			from,
			to,
			weights,
			first: weights[0],
			last: weights.at(-1),
			change: changeText(found[0].kg, found.at(-1)!.kg, picked)
		},
		notes: []
	};
}

/** Worked out from the weights as they're shown, so that it always matches the two beside it. */
function changeText(first: number, last: number, unit: WeightUnit) {
	const asShown = (kg: number) =>
		toKg(
			unit,
			weightFields(unit, kg).map(({ shown }) => parseNumber(shown))
		);
	const change = asShown(last) - asShown(first);
	if (change === 0) return 'no change';
	const size = weightText(Math.abs(change), unit).replace(/^0 st /, '');
	return `${change < 0 ? 'down' : 'up'} ${size}`;
}
