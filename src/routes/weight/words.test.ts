import { expect, test } from 'vitest';
import type { WeightUnit } from '#lib/ui/weight.ts';
import { changeText, rangeStart } from './words.ts';

const TODAY = '2026-12-26';
const weight = (day: string, kg: number) =>
	({ id: day, day, kg, time: '07:12', source: 'typed' }) as const;

test.each([
	['2026-12-26', '2026-11-26', '2026-09-26', '2025-12-26'],
	// The month before has no such day.
	['2027-03-31', '2027-02-28', '2026-12-31', '2026-03-31'],
	['2028-02-29', '2028-01-29', '2027-11-29', '2027-02-28']
])('from %s, the ranges start on the same day of an earlier month', (today, ...starts) => {
	expect((['month', 'quarter', 'year'] as const).map((range) => rangeStart(range, today))).toEqual(
		starts
	);
	expect('0001-01-01' >= rangeStart('all', today)).toBe(true);
});

test.each<[WeightUnit, number, number, string]>([
	['kg', 79, 78.4, '0.6 kg less than on 28 November.'],
	['kg', 78, 80, '2.0 kg more than on 28 November.'],
	// Shown as 79.0 and 78.9, though they're 0.02 apart.
	['kg', 78.96, 78.94, '0.1 kg less than on 28 November.'],
	['kg', 79.01, 78.99, 'The same as on 28 November.'],
	// Shown as 174.2 lb and 172.8 lb, or 12 st 6.2 lb and 12 st 4.8 lb.
	['lb', 79, 78.4, '1.4 lb less than on 28 November.'],
	['st', 79, 78.4, '1.4 lb less than on 28 November.'],
	// From 11 st 13.0 lb to 12 st 2.0 lb.
	['st', 167 * 0.45359237, 170 * 0.45359237, '3.0 lb more than on 28 November.']
])('in %s, from %d kg to %d kg', (unit, first, latest, words) => {
	const weights = [
		weight('2026-12-26', latest),
		weight('2026-12-01', 99),
		weight('2026-11-28', first)
	];

	expect(changeText(weights, unit, TODAY)).toBe(words);
});

test('the change says the year when it is another one, and needs two weights', () => {
	const [latest, first] = [weight('2026-12-26', 80), weight('2025-12-26', 81)];

	expect(changeText([latest, first], 'kg', TODAY)).toBe('1.0 kg less than on 26 December 2025.');
	expect(changeText([latest], 'kg', TODAY)).toBe('');
	expect(changeText([], 'kg', TODAY)).toBe('');
});
