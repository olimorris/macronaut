/** What the Weight screen says about weights, and how far back its chart goes. */
import type { Weight } from '#lib/server/weight/weights.ts';
import { shortDate, weightParts, type WeightUnit } from '#lib/ui/weight.ts';

export type ShownWeight = Pick<Weight, 'id' | 'kg' | 'day' | 'time' | 'source'>;

export const RANGES = {
	month: { label: '1 month', months: 1, none: 'No weights in the last month.' },
	quarter: { label: '3 months', months: 3, none: 'No weights in the last 3 months.' },
	year: { label: '1 year', months: 12, none: 'No weights in the last year.' },
	all: { label: 'All', months: null, none: 'No weights yet.' }
} as const;

export type Range = keyof typeof RANGES;

/** The first day of a range that ends today. A day the month doesn't have becomes its last one. */
export function rangeStart(range: Range, today: string): string {
	const { months } = RANGES[range];
	if (months === null) return '';
	const [year, month, day] = today.split('-').map(Number);
	const lastOfMonth = new Date(Date.UTC(year, month - months, 0));
	const start = new Date(lastOfMonth);
	start.setUTCDate(Math.min(day, lastOfMonth.getUTCDate()));
	return start.toISOString().slice(0, 10);
}

const SOURCES = { device: 'from your scale', typed: 'typed in' };

/** Such as "Today at 07:12, from your scale" or "Thu 24 Dec at 07:30, typed in". */
export function takenText({ day, time, source }: ShownWeight, today: string): string {
	const date =
		day === today
			? 'Today'
			: shortDate(day, today, { weekday: 'short', day: 'numeric', month: 'short' });
	return `${date} at ${time}, ${SOURCES[source]}`;
}

/** Such as "24 December", without its weekday. */
export const longDate = (day: string, today: string) =>
	shortDate(day, today, { day: 'numeric', month: 'long' });

/** In tenths of a kg or a pound, from the weight as it's shown. */
const asShown = (kg: number, unit: WeightUnit) =>
	weightParts(kg, unit).reduce(
		(sum, part) => sum + Math.round(Number(part.value) * 10) * (part.unit === 'st' ? 14 : 1),
		0
	);

/**
 * How the latest weight compares with the first of some, such as "0.6 kg less than on 28 November."
 * Takes them newest first. Empty with fewer than two.
 */
export function changeText(weights: ShownWeight[], unit: WeightUnit, today: string): string {
	if (weights.length < 2) return '';
	const [latest, first] = [weights[0], weights.at(-1)!];
	const change = asShown(latest.kg, unit) - asShown(first.kg, unit);
	const date = longDate(first.day, today);
	if (change === 0) return `The same as on ${date}.`;
	const size = `${(Math.abs(change) / 10).toFixed(1)} ${unit === 'kg' ? 'kg' : 'lb'}`;
	return `${size} ${change < 0 ? 'less' : 'more'} than on ${date}.`;
}
