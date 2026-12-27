import { expect, test } from 'vitest';
import { toKg, weightChart, weightFields, weightText, weightWithDecimal } from './weight.ts';

const LB = 0.45359237;

test.each([
	[80, '80 kg', '176.4 lb', '12 st 8.4 lb'],
	[80.25, '80.3 kg', '176.9 lb', '12 st 8.9 lb'],
	[5, '5 kg', '11 lb', '0 st 11 lb']
])('%d kg is written in each unit', (kg, inKg, inPounds, inStone) => {
	expect(weightText(kg, 'kg')).toBe(inKg);
	expect(weightText(kg, 'lb')).toBe(inPounds);
	expect(weightText(kg, 'st')).toBe(inStone);
});

test.each([
	[167.94, '11 st 13.9 lb', ['11', '13.9']],
	[167.96, '12 st 0 lb', ['12', '0']],
	[168, '12 st 0 lb', ['12', '0']]
])('%d lb never shows as 14 lb', (pounds, words, fields) => {
	expect(weightText(pounds * LB, 'st')).toBe(words);
	expect(weightFields('st', pounds * LB).map(({ shown }) => shown)).toEqual(fields);
});

test("whole weights keep their decimal here, and Today's don't gain one", () => {
	expect(weightWithDecimal(79, 'kg')).toBe('79.0 kg');
	expect(weightWithDecimal(168 * LB, 'lb')).toBe('168.0 lb');
	expect(weightWithDecimal(168 * LB, 'st')).toBe('12 st 0.0 lb');
	expect(weightText(79, 'kg')).toBe('79 kg');
});

test('typed weights become kg, with a blank stone or pounds as none', () => {
	expect(toKg('kg', [80.5])).toBe(80.5);
	expect(toKg('lb', [100])).toBeCloseTo(45.359237, 9);
	expect(toKg('st', [12, 7])).toBeCloseTo(79.37866475, 9);
	expect(toKg('st', [12, null])).toBeCloseTo(76.20351816, 9);
	expect(toKg('st', [null, 7])).toBeCloseTo(3.17514659, 9);
	expect(toKg('st', [12, NaN])).toBeNaN();
});

test('the chart spaces days by date, between round numbers either side of the weights', () => {
	const { points, scale, middle } = weightChart(
		[
			{ day: '2026-12-01', kg: 82 },
			{ day: '2026-12-02', kg: 81 },
			{ day: '2026-12-11', kg: 80 }
		],
		'kg'
	);

	expect(points.map(({ x }) => Math.round(x))).toEqual([0, 10, 100]);
	expect(points.map(({ y }) => y)).toEqual([0, 50, 100]);
	expect(scale).toEqual(['82', '81', '80']);
	expect(middle).toEqual({ day: '2026-12-06', x: 50 });
});

test('one weight is in the middle, on a scale with some height', () => {
	const { points, scale } = weightChart([{ day: '2026-12-26', kg: 80 }], 'kg');

	expect(points).toEqual([{ x: 50, y: 100 }]);
	expect(scale).toEqual(['81', '80']);
});

test('in stone, the scale goes up in stone and pounds', () => {
	const days = [
		{ day: '2026-12-01', kg: 160 * LB },
		{ day: '2026-12-26', kg: 180 * LB }
	];

	expect(weightChart(days, 'st').scale).toEqual(['13st 0', '12st 7', '12st 0', '11st 7', '11st 0']);
});

test('weights that are close together get half kilos on the scale', () => {
	const days = [
		{ day: '2026-11-28', kg: 79.1 },
		{ day: '2026-12-26', kg: 78.4 }
	];

	expect(weightChart(days, 'kg').scale).toEqual(['79.5', '79', '78.5', '78']);
});
