import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase, type Db } from '../db/index.ts';
import { createdFoods } from '../db/schema.ts';
import { addUser } from '../db/testing.ts';
import { setGoal } from '../goals/goals.ts';
import { addLogEntry } from '../log/entries.ts';
import { readSummary, summaryInput, summaryOutput } from './read-summary.ts';

let db: Db;
let ann: number;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
	db = openDatabase(':memory:');
	ann = addUser(db);
});

afterEach(() => {
	vi.useRealTimers();
	db.$client.close();
});

const eat = (day: string, values: Partial<Parameters<typeof addLogEntry>[1]> = {}) =>
	addLogEntry(db, {
		userId: ann,
		day,
		meal: 'lunch',
		addedBy: 'person',
		isEstimate: false,
		calories: 100,
		protein: 10,
		carbs: 10,
		fat: 10,
		...values
	});

const sum = (from: string, to: string) => {
	const summary = readSummary(db, ann, { from, to });
	expect(summaryOutput.safeParse(summary).success).toBe(true);
	return summary;
};

const goal = (from: string, calories: number | null) =>
	setGoal(db, ann, from, { calories, protein: null, carbs: null, fat: null });

test('averages are per logged day, both ends count, and empty days are counted apart', () => {
	eat('2026-11-30', { calories: 9000 });
	eat('2026-12-01', { calories: 1500 });
	eat('2026-12-01', { calories: 500 });
	eat('2026-12-04', { calories: 3000 });
	eat('2026-12-05', { calories: 9000 });

	const { days, averagePerLoggedDay } = sum('2026-12-01', '2026-12-04');

	expect(days).toEqual({ finished: 4, logged: 2, nothingLogged: 2 });
	expect(averagePerLoggedDay).toMatchObject({
		calories: { value: 2500, incomplete: false },
		protein: { value: 15, incomplete: false }
	});
});

test('each day is held to the goal it had, when the goal changes partway', () => {
	goal('2026-12-02', 2000);
	goal('2026-12-04', 1500);
	for (const day of ['01', '02', '03', '04', '05']) eat(`2026-12-${day}`, { calories: 1800 });
	eat('2026-12-03', { calories: 200 });

	const { daysAgainstGoal } = sum('2026-12-01', '2026-12-06');

	expect(daysAgainstGoal.calories).toEqual({
		noGoal: 1,
		under: 1,
		exactlyOn: 1,
		over: 2,
		cannotTell: 0
	});
	expect(daysAgainstGoal.protein).toMatchObject({ noGoal: 5 });
});

test('a goal met by adding up decimals is exactly met', () => {
	goal('2026-12-01', 0.3);
	eat('2026-12-01', { calories: 0.1 });
	eat('2026-12-01', { calories: 0.2 });

	expect(sum('2026-12-01', '2026-12-01').daysAgainstGoal.calories.exactlyOn).toBe(1);
});

test('an incomplete day is over goal only if what is known already is', () => {
	goal('2026-12-01', 2000);
	for (const [day, calories] of [
		['2026-12-01', 2001],
		['2026-12-02', 2000],
		['2026-12-03', 500]
	] as const) {
		eat(day, { calories });
		eat(day, { calories: null });
	}

	const { daysAgainstGoal, averagePerLoggedDay, notes } = sum('2026-12-01', '2026-12-03');

	expect(daysAgainstGoal.calories).toMatchObject({ over: 1, cannotTell: 2, under: 0 });
	expect(averagePerLoggedDay).toMatchObject({ calories: { value: 1500.33, incomplete: true } });
	expect(notes.join()).toMatch(/incomplete.*: calories\./);
});

test('values that were never recorded are unknown, not zero', () => {
	eat('2026-12-01', { fat: null });

	const { averagePerLoggedDay, macroSplit } = sum('2026-12-01', '2026-12-01');

	expect(averagePerLoggedDay).toMatchObject({ fat: { value: 'unknown', incomplete: true } });
	expect(macroSplit).toEqual({
		proteinPercent: 'unknown',
		carbsPercent: 'unknown',
		fatPercent: 'unknown',
		incomplete: true
	});
});

test('the macro split is by calories, and leaves out entries with a gap', () => {
	// 100, 200 and 90 kcal.
	eat('2026-12-01', { protein: 25, carbs: 50, fat: 10 });
	const split = { proteinPercent: 25.6, carbsPercent: 51.3, fatPercent: 23.1 };
	expect(sum('2026-12-01', '2026-12-01').macroSplit).toEqual({ ...split, incomplete: false });

	eat('2026-12-01', { protein: 500, carbs: null, fat: 0 });

	expect(sum('2026-12-01', '2026-12-01').macroSplit).toEqual({ ...split, incomplete: true });
});

test('today is given apart, and later days are left out', () => {
	goal('2026-12-01', 2000);
	eat('2026-12-25', { calories: 2500 });
	eat('2026-12-26', { calories: 300 });
	eat('2026-12-27', { calories: 9000 });

	const summary = sum('2026-12-25', '2026-12-31');

	expect(summary.days).toEqual({ finished: 1, logged: 1, nothingLogged: 0 });
	expect(summary.averagePerLoggedDay).toMatchObject({ calories: { value: 2500 } });
	expect(summary.daysAgainstGoal.calories).toMatchObject({ over: 1, under: 0 });
	expect(summary.today).toMatchObject({ date: '2026-12-26', totals: { calories: { value: 300 } } });
	expect(sum('2026-12-01', '2026-12-25')).not.toHaveProperty('today');
});

test('a period with no finished days has nothing to average', () => {
	eat('2026-12-26');
	for (const [from, to] of [
		['2026-12-26', '2026-12-26'],
		['2027-01-01', '2027-01-31']
	]) {
		const { days, averagePerLoggedDay } = sum(from, to);
		expect(days).toEqual({ finished: 0, logged: 0, nothingLogged: 0 });
		expect(averagePerLoggedDay).toMatch(/Nothing is logged/);
	}
});

test('the most-logged foods are counted by food, whatever each entry was called', () => {
	const add = (name: string) =>
		db.insert(createdFoods).values({ name, per: 'g' }).returning().get().id;
	const [oats, tea] = [add('Oats'), add('Tea')];
	eat('2026-12-01', { createdFoodId: oats, name: 'Oats' });
	eat('2026-12-02', { createdFoodId: tea, name: 'Tea' });
	eat('2026-12-03', { createdFoodId: oats, name: 'Rolled oats' });
	for (let i = 0; i < 3; i++) eat('2026-12-03', { name: 'Stew', isEstimate: true });

	expect(sum('2026-12-01', '2026-12-03').mostLogged).toEqual([
		{ foodId: `created-${oats}`, name: 'Rolled oats', times: 2 },
		{ foodId: `created-${tea}`, name: 'Tea', times: 1 }
	]);
});

test("another person's entries and goals are left out", () => {
	const ben = addUser(db);
	eat('2026-12-01', { userId: ben });
	setGoal(db, ben, '2026-12-01', { calories: 1, protein: 1, carbs: 1, fat: 1 });

	expect(sum('2026-12-01', '2026-12-01').days.logged).toBe(0);
	eat('2026-12-01');
	expect(sum('2026-12-01', '2026-12-01').daysAgainstGoal.calories.noGoal).toBe(1);
});

test('a period that ends before it starts is refused', () => {
	expect(summaryInput.safeParse({ from: '2026-12-02', to: '2026-12-01' }).success).toBe(false);
	expect(summaryInput.safeParse({ from: '2026-12-01', to: '2026-12-01' }).success).toBe(true);
});
