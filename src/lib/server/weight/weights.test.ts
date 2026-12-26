import { afterEach, beforeEach, expect, test } from 'vitest';
import { removePerson } from '../auth/people.ts';
import { openDatabase, type Db } from '../db/index.ts';
import { addUser } from '../db/testing.ts';
import { setWeightUnit } from './unit.ts';
import {
	addWeight,
	allWeights,
	findWeight,
	latestOfEachDay,
	latestWeight,
	removeWeight,
	updateWeight
} from './weights.ts';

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

const add = (day: string, time: string, kg: number, userId = ann) =>
	addWeight(db, { userId, kg, day, time, source: 'typed' });

test('weights are newest first by when they were taken, and then by when they were added', () => {
	add('2026-12-25', '21:00', 81);
	add('2026-12-26', '07:05', 80);
	add('2026-12-26', '07:05', 80.5);
	add('2026-12-25', '07:00', 82);

	expect(allWeights(db, ann).map(({ kg }) => kg)).toEqual([80.5, 80, 81, 82]);
	expect(latestWeight(db, ann)?.kg).toBe(80.5);
	expect(latestOfEachDay(allWeights(db, ann)).map(({ kg }) => kg)).toEqual([81, 80.5]);
});

test("someone else's weights can't be seen, corrected or deleted, even with their ID", () => {
	const weight = add('2026-12-26', '07:05', 80);

	expect(allWeights(db, ben)).toEqual([]);
	expect(latestWeight(db, ben)).toBeUndefined();
	expect(findWeight(db, ben, weight.id)).toBeUndefined();
	expect(updateWeight(db, ben, weight.id, { kg: 1, day: '2026-01-01', time: '00:00' })).toBe(false);
	expect(removeWeight(db, ben, weight.id)).toBe(false);
	expect(allWeights(db, ann)).toEqual([weight]);
});

test("removing an account deletes its weights and nobody else's", () => {
	add('2026-12-26', '07:05', 80);
	const kept = add('2026-12-26', '07:05', 60, ben);

	expect(removePerson(db, ben, ann)).toBe('removed');

	expect(allWeights(db, ann)).toEqual([]);
	expect(allWeights(db, ben)).toEqual([kept]);
});

test('changing the unit changes no saved weight', () => {
	add('2026-12-26', '07:05', 80.123456);
	const before = allWeights(db, ann);

	for (const unit of ['lb', 'st', 'kg'] as const) {
		setWeightUnit(db, ann, unit);
		expect(allWeights(db, ann)).toEqual(before);
	}
});

test('correcting a weight a device sent still says a device sent it', () => {
	const { id } = addWeight(db, {
		userId: ann,
		kg: 80,
		day: '2026-12-26',
		time: '07:05',
		source: 'device'
	});

	updateWeight(db, ann, id, { kg: 79, day: '2026-12-25', time: '08:00' });

	expect(findWeight(db, ann, id)).toMatchObject({
		kg: 79,
		day: '2026-12-25',
		time: '08:00',
		source: 'device'
	});
});

test.each([
	['2026-02-30', '07:05', 80],
	['2026-12-26', '24:00', 80],
	['2026-12-26', '7:05', 80],
	['2026-12-26', '07:05:30', 80],
	['2026-12-26', '07:05', 0]
])('the database refuses %s at %s with %d kg', (day, time, kg) => {
	expect(() => add(day, time, kg)).toThrow();
});
