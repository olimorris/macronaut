import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { openDatabase, type Db } from '../db/index.ts';
import { addUser } from '../db/testing.ts';
import { goalForDay, setGoal, type Targets } from './goals.ts';
import { todayFor } from './today.ts';

let db: Db;
let ann: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
});

afterEach(() => {
	db.$client.close();
});

const targets = (calories: number | null): Targets => ({
	calories,
	protein: 150,
	carbs: null,
	fat: 80
});
const caloriesOn = (day: string) => goalForDay(db, ann, day)?.calories;

test('a new goal starts today, and earlier days keep theirs', () => {
	setGoal(db, ann, '2026-12-01', targets(2000));

	setGoal(db, ann, '2026-12-26', targets(2400));

	expect(caloriesOn('2026-11-30')).toBeUndefined();
	expect(caloriesOn('2026-12-25')).toBe(2000);
	expect(caloriesOn('2026-12-26')).toBe(2400);
	expect(caloriesOn('2027-03-01')).toBe(2400);
});

test("saving again on the same day replaces that day's goal", () => {
	setGoal(db, ann, '2026-12-26', targets(2000));

	setGoal(db, ann, '2026-12-26', targets(null));

	expect(goalForDay(db, ann, '2026-12-26')).toMatchObject({ calories: null, protein: 150 });
});

test('a goal saved after travelling west is not overtaken the next day', () => {
	setGoal(db, ann, '2026-12-27', targets(2000));

	setGoal(db, ann, '2026-12-26', targets(2400));

	expect(caloriesOn('2026-12-27')).toBe(2400);
});

test("one person can't read or change another's goals", () => {
	const ben = addUser(db);
	setGoal(db, ann, '2026-12-26', targets(2000));

	expect(goalForDay(db, ben, '2026-12-26')).toBeUndefined();
	setGoal(db, ben, '2026-12-26', targets(3000));
	expect(caloriesOn('2026-12-26')).toBe(2000);
});

describe('today', () => {
	// Noon UTC on the 26th is already the 27th in Kiritimati, and still the 25th at UTC-12.
	const lateMorning = new Date('2026-12-26T11:00:00Z');

	test.each([
		['ahead of', 'Pacific/Kiritimati', '2026-12-27'],
		['behind', 'Etc/GMT+12', '2026-12-25']
	])("follows a person %s the server's date", (_, zone, expected) => {
		expect(todayFor(db, ann, zone, lateMorning)).toEqual({ today: expected, timeZone: zone });
	});

	test('uses the last reported zone when none is reported, or a made-up one', () => {
		todayFor(db, ann, 'Pacific/Kiritimati', lateMorning);

		expect(todayFor(db, ann, undefined, lateMorning).today).toBe('2026-12-27');
		expect(todayFor(db, ann, 'Mars/Olympus', lateMorning).today).toBe('2026-12-27');
	});

	test("is UTC's until a zone is known", () => {
		expect(todayFor(db, ann, undefined, lateMorning)).toEqual({
			today: '2026-12-26',
			timeZone: null
		});
	});
});
