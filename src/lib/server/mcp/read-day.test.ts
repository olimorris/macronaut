import { afterEach, beforeEach, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { openDatabase, type Db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { addUser } from '../db/testing.ts';
import { setGoal } from '../goals/goals.ts';
import { todayFor } from '../goals/today.ts';
import { addLogEntry } from '../log/entries.ts';
import { dayInput, dayOutput, readDay } from './read-day.ts';

let db: Db;
let ann: number;
const DAY = '2026-12-26';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
});

afterEach(() => {
	db.$client.close();
});

const eat = (values: Partial<Parameters<typeof addLogEntry>[1]>) =>
	addLogEntry(db, {
		userId: ann,
		day: DAY,
		meal: 'lunch',
		addedBy: 'person',
		isEstimate: false,
		...values
	});

test('entries are listed by meal, and only for the day asked for', () => {
	eat({ meal: 'breakfast', name: 'Porridge', amount: 40, amountUnit: 'g', calories: 150 });
	eat({ meal: 'snacks', name: 'Apple', calories: 50 });
	eat({ day: '2026-12-25', name: 'Turkey', calories: 900 });

	const day = readDay(db, ann, DAY);

	expect(day.date).toBe(DAY);
	expect(day.meals.breakfast).toMatchObject([{ name: 'Porridge', amount: '40 g', calories: 150 }]);
	expect(day.meals.snacks).toMatchObject([{ name: 'Apple' }]);
	expect(day.meals.lunch).toEqual([]);
	expect(day.totals.calories).toEqual({ value: 200, incomplete: false });
	expect(dayOutput.safeParse(day).success).toBe(true);
});

test('an unknown value is called unknown, and makes its total incomplete', () => {
	eat({ name: 'Bread', calories: 200, sugar: 0, protein: 8 });
	eat({ name: 'Mystery stew', calories: null, sugar: 0, protein: 20 });

	const { meals, totals, notes } = readDay(db, ann, DAY);

	expect(meals.lunch[1]).toMatchObject({ amount: 'unknown', calories: 'unknown', sugar: 0 });
	expect(totals.calories).toEqual({ value: 200, incomplete: true });
	expect(totals.protein).toEqual({ value: 28, incomplete: false });
	expect(totals.sugar).toEqual({ value: 0, incomplete: false });
	expect(totals.salt).toEqual({ value: 'unknown', incomplete: true });
	expect(notes.join()).toMatch(/incomplete.*calories.*salt/);
	expect(notes.join()).not.toMatch(/protein|sugar/);
});

test('goals are the ones for that day, and a day with none says so', () => {
	setGoal(db, ann, '2026-12-20', { calories: 2000, protein: 120, carbs: null, fat: null });
	setGoal(db, ann, '2026-12-27', { calories: 1800, protein: null, carbs: null, fat: null });

	expect(readDay(db, ann, DAY).goals).toEqual({
		calories: 2000,
		protein: 120,
		carbs: 'not set',
		fat: 'not set'
	});
	expect(readDay(db, ann, '2026-12-19').goals).toBe('No goal is set for this day');
});

test("with no date it reads the person's own today", () => {
	db.update(users).set({ timeZone: 'Pacific/Kiritimati' }).where(eq(users.id, ann)).run();
	const { today } = todayFor(db, ann);

	expect(readDay(db, ann)).toMatchObject({ date: today, isToday: true });
	expect(readDay(db, ann, '2020-01-01')).toMatchObject({ isToday: false });
});

test.each(['2026-02-30', 'today', '26-12-2026'])('%s is not a date it takes', (date) => {
	expect(dayInput.safeParse({ date }).success).toBe(false);
});

test('gaps in alcohol and caffeine are flagged on their totals, and left out of the note', () => {
	const known = { calories: 1, protein: 1, carbs: 1, fat: 1, saturatedFat: 1, sugar: 1, fibre: 1 };
	eat({ name: 'Bitter', ...known, salt: 1, alcohol: 17.7 });
	eat({ name: 'Crisps', ...known, salt: 1 });

	const { totals, notes, units, meals } = readDay(db, ann, DAY);

	expect(totals.alcohol).toEqual({ value: 17.7, incomplete: true });
	expect(totals.caffeine).toEqual({ value: 'unknown', incomplete: true });
	expect(meals.lunch[0]).toMatchObject({ alcohol: 17.7, caffeine: 'unknown' });
	expect(notes).toEqual([]);
	expect(units).toContain('Caffeine is milligrams');

	eat({ name: 'Stew' });
	expect(readDay(db, ann, DAY).notes.join()).toMatch(/incomplete.*: calories, .*, salt\.$/);
});
