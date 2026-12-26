/** How weights are shown, typed in and drawn. They're always saved in kg. */
import { fine } from './format.ts';

/** `st` is stone and pounds. */
export const WEIGHT_UNITS = ['kg', 'lb', 'st'] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

const KG_PER_LB = 0.45359237;
const LB_PER_STONE = 14;

/** Rounded to a tenth of a pound before it's split, so that 13.96 lb is the next stone, not 14 lb. */
function stoneAndPounds(kg: number) {
	const tenths = Math.round((kg / KG_PER_LB) * 10);
	const perStone = LB_PER_STONE * 10;
	return { stone: Math.floor(tenths / perStone), pounds: (tenths % perStone) / 10 };
}

/** Such as "80.5 kg", "177.5 lb" or "12 st 9.5 lb". */
export function weightText(kg: number, unit: WeightUnit): string {
	if (unit === 'kg') return `${fine(kg)} kg`;
	if (unit === 'lb') return `${fine(kg / KG_PER_LB)} lb`;
	const { stone, pounds } = stoneAndPounds(kg);
	return `${fine(stone)} st ${fine(pounds)} lb`;
}

/** The fields a weight is typed in, with what each shows for a saved one. */
export function weightFields(unit: WeightUnit, kg?: number) {
	if (unit === 'st') {
		const { stone, pounds } = kg === undefined ? {} : stoneAndPounds(kg);
		return [
			{ name: 'stone', label: 'Stone', shown: stone === undefined ? '' : fine(stone) },
			{ name: 'pounds', label: 'Pounds', shown: pounds === undefined ? '' : fine(pounds) }
		];
	}
	const value = kg === undefined ? '' : fine(unit === 'kg' ? kg : kg / KG_PER_LB);
	return [{ name: 'weight', label: `Weight (${unit})`, shown: value }];
}

/** The kg from numbers typed in `weightFields`, in their order. One left blank counts as zero. */
export function toKg(unit: WeightUnit, typed: (number | null)[]): number {
	const [first, second] = typed.map((value) => value ?? 0);
	if (unit === 'kg') return first;
	return (unit === 'lb' ? first : first * LB_PER_STONE + second) * KG_PER_LB;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Where each day's weight goes on the chart, as percentages from the left and the top. Days are
 * spaced by date. The scale runs between the round numbers either side of the weights.
 */
export function weightChart(days: { day: string; kg: number }[], unit: WeightUnit) {
	// Rounded, or 12 st exactly can come out a hair above it and add a line to the scale.
	const inUnit = ({ kg }: { kg: number }) =>
		Math.round((unit === 'kg' ? kg : kg / KG_PER_LB) * 1000) / 1000;
	const at = ({ day }: { day: string }) => Date.parse(`${day}T00:00:00Z`) / DAY;

	const values = days.map(inUnit);
	const [low, high] = [Math.min(...values), Math.max(...values)];
	const step = stepFor(high - low, unit);
	const bottom = Math.floor(low / step);
	// A weight on a round number, with no others, still needs some height.
	const top = Math.max(Math.ceil(high / step), bottom + 1);

	const [first, last] = [at(days[0]), at(days.at(-1)!)];
	return {
		points: days.map((day, index) => ({
			x: first === last ? 50 : ((at(day) - first) / (last - first)) * 100,
			y: ((top - values[index] / step) / (top - bottom)) * 100
		})),
		/** Evenly spaced, from the top down. */
		scale: Array.from({ length: top - bottom + 1 }, (_, index) =>
			weightText((top - index) * step * (unit === 'kg' ? 1 : KG_PER_LB), unit)
		)
	};
}

/** The gap between the scale's lines, in kg or pounds, that covers a range in about four. */
function stepFor(range: number, unit: WeightUnit) {
	const enough = (step: number) => range / step <= 4;
	if (unit === 'st') {
		const part = [1, 2, 7].find(enough);
		if (part) return part;
	}
	for (let size = unit === 'st' ? LB_PER_STONE : 1; ; size *= 10) {
		const step = [1, 2, 5].map((times) => times * size).find(enough);
		if (step) return step;
	}
}
