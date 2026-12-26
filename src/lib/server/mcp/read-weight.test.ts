import { afterEach, beforeEach, expect, test } from 'vitest';
import { toKg } from '../../ui/weight.ts';
import { openDatabase, type Db } from '../db/index.ts';
import { addUser } from '../db/testing.ts';
import { setWeightUnit } from '../weight/unit.ts';
import { addWeight } from '../weight/weights.ts';
import { readWeight, weightInput, weightOutput } from './read-weight.ts';

let db: Db;
let ann: number;
let ben: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	[ann, ben] = [addUser(db), addUser(db)];
});

afterEach(() => {
	db.$client.close();
});

const weigh = (day: string, kg: number, { time = '07:00', userId = ann } = {}) =>
	addWeight(db, { userId, kg, day, time, source: 'typed' });

const read = (dates: { from?: string; to?: string } = {}) => {
	const reading = readWeight(db, ann, weightInput.parse(dates));
	expect(weightOutput.safeParse(reading).success).toBe(true);
	return reading;
};

const DECEMBER = { from: '2026-12-01', to: '2026-12-26' };

test('a period has the weights on both its ends, oldest first, and the change between them', () => {
	weigh('2026-11-30', 90);
	weigh('2026-12-26', 80.5, { time: '21:00' });
	weigh('2026-12-26', 80);
	weigh('2026-12-01', 82);
	weigh('2026-12-27', 70);
	weigh('2026-12-10', 60, { userId: ben });

	const first = { date: '2026-12-01', time: '07:00', weight: '82 kg' };
	const last = { date: '2026-12-26', time: '21:00', weight: '80.5 kg' };
	expect(read(DECEMBER)).toEqual({
		unit: 'kilograms (kg)',
		period: {
			...DECEMBER,
			weights: [first, { date: '2026-12-26', time: '07:00', weight: '80 kg' }, last],
			first,
			last,
			change: 'down 1.5 kg'
		},
		notes: []
	});
});

test('with no dates it is the latest weight', () => {
	weigh('2026-12-20', 80);
	weigh('2026-12-01', 82);
	weigh('2026-12-25', 60, { userId: ben });

	expect(read()).toEqual({
		unit: 'kilograms (kg)',
		latest: { date: '2026-12-20', time: '07:00', weight: '80 kg' },
		notes: []
	});
});

test('with no weights it says so, even when someone else has some, and gives no change', () => {
	weigh('2026-12-10', 60, { userId: ben });

	expect(read()).toEqual({
		unit: 'kilograms (kg)',
		notes: ['This person has not recorded any weights.']
	});
	expect(read(DECEMBER)).toEqual({
		unit: 'kilograms (kg)',
		period: { ...DECEMBER, weights: [] },
		notes: ['No weights were recorded in this period.']
	});
});

test('with one weight it gives it, and says there are not enough to show a change', () => {
	weigh('2026-12-10', 80);

	const { period, notes } = read(DECEMBER);

	expect(period).toEqual({
		...DECEMBER,
		weights: [{ date: '2026-12-10', time: '07:00', weight: '80 kg' }]
	});
	expect(notes.join()).toContain('not enough to show a change');
});

test.each([
	['lb', 'pounds (lb)', '178.5 lb', '176 lb', 'down 2.5 lb'],
	['st', 'stone and pounds (st and lb)', '12 st 10.5 lb', '12 st 8 lb', 'down 2.5 lb']
] as const)('in %s, the weights and the change are in it', (unit, name, first, last, change) => {
	setWeightUnit(db, ann, unit);
	weigh('2026-12-01', toKg('lb', [178.5]));
	weigh('2026-12-26', toKg('lb', [176]));

	expect(read(DECEMBER)).toMatchObject({
		unit: name,
		period: { first: { weight: first }, last: { weight: last }, change }
	});
	expect(read()).toMatchObject({ unit: name, latest: { weight: last } });
});

test('a change of more than a stone is in stone and pounds', () => {
	setWeightUnit(db, ann, 'st');
	weigh('2026-12-01', toKg('st', [12, 0]));
	weigh('2026-12-26', toKg('st', [13, 1.5]));

	expect(read(DECEMBER).period?.change).toBe('up 1 st 1.5 lb');
});

test.each([
	// Both show as 80.4 kg, though the first is a little more.
	[80.44, 80.36, 'no change'],
	// These show as 80.4 kg and 80.5 kg, though they're almost the same.
	[80.44, 80.46, 'up 0.1 kg']
])('the change from %d to %d kg matches the weights shown', (first, last, change) => {
	weigh('2026-12-01', first);
	weigh('2026-12-26', last);

	expect(read(DECEMBER).period?.change).toBe(change);
});

test.each([
	['only one date', { from: '2026-12-01' }],
	['dates the wrong way round', { from: '2026-12-26', to: '2026-12-01' }],
	['a date that is not real', { from: '2026-02-30', to: '2026-12-01' }]
])('%s is refused', (_, dates) => {
	expect(weightInput.safeParse(dates).success).toBe(false);
});
