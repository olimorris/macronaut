import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase, type Db } from '../db/index.ts';
import { createdFoods } from '../db/schema.ts';
import { addUser } from '../db/testing.ts';
import { setGoal } from '../goals/goals.ts';
import { setMarkedComplete } from '../log/complete.ts';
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

	const { days, figuresForAllLoggedDays } = sum('2026-12-01', '2026-12-04');

	expect(days).toEqual({ counted: 4, logged: 2, nothingLogged: 2 });
	expect(figuresForAllLoggedDays).toMatchObject({
		days: 2,
		averagePerDay: {
			calories: { value: 2500, incomplete: false },
			protein: { value: 15, incomplete: false }
		}
	});
});

test('each day is held to the goal it had, when the goal changes partway', () => {
	goal('2026-12-02', 2000);
	goal('2026-12-04', 1500);
	for (const day of ['01', '02', '03', '04', '05']) eat(`2026-12-${day}`, { calories: 1800 });
	eat('2026-12-03', { calories: 200 });

	const { daysAgainstGoal } = sum('2026-12-01', '2026-12-06').figuresForAllLoggedDays;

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

	expect(
		sum('2026-12-01', '2026-12-01').figuresForAllLoggedDays.daysAgainstGoal.calories.exactlyOn
	).toBe(1);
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

	const { figuresForAllLoggedDays, notes } = sum('2026-12-01', '2026-12-03');
	const { daysAgainstGoal, averagePerDay } = figuresForAllLoggedDays;

	expect(daysAgainstGoal.calories).toMatchObject({ over: 1, cannotTell: 2, under: 0 });
	expect(averagePerDay).toMatchObject({ calories: { value: 1500.33, incomplete: true } });
	expect(notes.join()).toMatch(/incomplete.*: calories\./);
});

test('values that were never recorded are unknown, not zero', () => {
	eat('2026-12-01', { fat: null });

	const { figuresForAllLoggedDays, macroSplit } = sum('2026-12-01', '2026-12-01');

	expect(figuresForAllLoggedDays.averagePerDay).toMatchObject({
		fat: { value: 'unknown', incomplete: true }
	});
	expect(macroSplit).toEqual({
		proteinPercent: 'unknown',
		carbsPercent: 'unknown',
		fatPercent: 'unknown',
		alcoholPercent: 'unknown',
		incomplete: true
	});
});

test('the macro split is by calories, and leaves out entries with a gap', () => {
	// 100, 200 and 90 kcal.
	eat('2026-12-01', { protein: 25, carbs: 50, fat: 10 });
	const split = {
		proteinPercent: 25.6,
		carbsPercent: 51.3,
		fatPercent: 23.1,
		alcoholPercent: 'unknown'
	};
	expect(sum('2026-12-01', '2026-12-01').macroSplit).toEqual({ ...split, incomplete: false });

	eat('2026-12-01', { protein: 500, carbs: null, fat: 0 });

	expect(sum('2026-12-01', '2026-12-01').macroSplit).toEqual({ ...split, incomplete: true });
});

test("alcohol has a share of the split, and an entry that doesn't give it still counts", () => {
	// 100, 200 and 90 kcal, and 110 from alcohol.
	eat('2026-12-01', { protein: 25, carbs: 50, fat: 10 });
	eat('2026-12-01', { protein: 0, carbs: 0, fat: 0, alcohol: 110 / 7 });

	expect(sum('2026-12-01', '2026-12-01').macroSplit).toEqual({
		...{ proteinPercent: 20, carbsPercent: 40, fatPercent: 18, alcoholPercent: 22 },
		incomplete: false
	});
});

test('no alcohol is a share of zero, and one only in an entry left out is unknown', () => {
	eat('2026-12-01', { alcohol: 0 });
	eat('2026-12-02', {});
	eat('2026-12-02', { protein: null, alcohol: 20 });

	expect(sum('2026-12-01', '2026-12-01').macroSplit.alcoholPercent).toBe(0);
	expect(sum('2026-12-02', '2026-12-02').macroSplit.alcoholPercent).toBe('unknown');
});

test('today is given apart, and later days are left out', () => {
	goal('2026-12-01', 2000);
	eat('2026-12-25', { calories: 2500 });
	eat('2026-12-26', { calories: 300 });
	eat('2026-12-27', { calories: 9000 });

	const summary = sum('2026-12-25', '2026-12-31');

	expect(summary.days).toEqual({ counted: 1, logged: 1, nothingLogged: 0 });
	expect(summary.figuresForAllLoggedDays.averagePerDay).toMatchObject({
		calories: { value: 2500 }
	});
	expect(summary.figuresForAllLoggedDays.daysAgainstGoal.calories).toMatchObject({
		over: 1,
		under: 0
	});
	expect(summary.today).toMatchObject({ date: '2026-12-26', totals: { calories: { value: 300 } } });
	expect(sum('2026-12-01', '2026-12-25')).not.toHaveProperty('today');
});

test('a period with no counted days has nothing to average', () => {
	eat('2026-12-26');
	for (const [from, to] of [
		['2026-12-26', '2026-12-26'],
		['2027-01-01', '2027-01-31']
	]) {
		const { days, figuresForAllLoggedDays } = sum(from, to);
		expect(days).toEqual({ counted: 0, logged: 0, nothingLogged: 0 });
		expect(figuresForAllLoggedDays.averagePerDay).toMatch(/Nothing is logged/);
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
	expect(
		sum('2026-12-01', '2026-12-01').figuresForAllLoggedDays.daysAgainstGoal.calories.noGoal
	).toBe(1);
});

test('each logged day is listed in order, with its totals, its goals and its mark', () => {
	setGoal(db, ann, '2026-12-02', { calories: 2000, protein: null, carbs: null, fat: null });
	setGoal(db, ann, '2026-12-04', { calories: 1500, protein: 90, carbs: null, fat: null });
	setMarkedComplete(db, ann, '2026-12-02', true);
	setMarkedComplete(db, ann, '2026-12-03', true);
	eat('2026-12-04', { calories: 700, fat: null });
	eat('2026-12-02', { calories: 1500 });
	eat('2026-12-02', { calories: null });
	eat('2026-12-01');

	const { latestLoggedDays, days } = sum('2026-12-01', '2026-12-05');

	const ten = { value: 10, incomplete: false };
	const notSet = { protein: 'not set', carbs: 'not set', fat: 'not set' };
	expect(latestLoggedDays).toEqual([
		{
			date: '2026-12-01',
			calories: { value: 100, incomplete: false },
			protein: ten,
			carbs: ten,
			fat: ten,
			goals: 'No goal is set for this day',
			markedComplete: false
		},
		{
			date: '2026-12-02',
			calories: { value: 1500, incomplete: true },
			protein: { value: 20, incomplete: false },
			carbs: { value: 20, incomplete: false },
			fat: { value: 20, incomplete: false },
			goals: { ...notSet, calories: 2000 },
			markedComplete: true
		},
		{
			date: '2026-12-04',
			calories: { value: 700, incomplete: false },
			protein: ten,
			carbs: ten,
			fat: { value: 'unknown', incomplete: true },
			goals: { ...notSet, calories: 1500, protein: 90 },
			markedComplete: false
		}
	]);
	// The 3rd is marked complete, but nothing is logged on it.
	expect(days).toEqual({ counted: 5, logged: 3, nothingLogged: 2 });
});

test('averages and goal counts are given for all logged days, and for the marked ones', () => {
	goal('2026-12-01', 2000);
	eat('2026-12-01', { calories: 1800 });
	eat('2026-12-02', { calories: 2400 });
	eat('2026-12-03', { calories: 300 });
	for (const day of ['01', '02', '04']) setMarkedComplete(db, ann, `2026-12-${day}`, true);

	const { figuresForAllLoggedDays, figuresForMarkedCompleteDays } = sum('2026-12-01', '2026-12-05');

	expect(figuresForAllLoggedDays).toMatchObject({
		days: 3,
		averagePerDay: { calories: { value: 1500 } },
		daysAgainstGoal: { calories: { over: 1, under: 2 } }
	});
	expect(figuresForMarkedCompleteDays).toMatchObject({
		days: 2,
		averagePerDay: { calories: { value: 2100 } },
		daysAgainstGoal: { calories: { over: 1, under: 1 } }
	});
});

test('with no logged day marked it says so, and calls none of them incomplete', () => {
	const ben = addUser(db);
	eat('2026-12-01');
	eat('2026-12-26');
	setMarkedComplete(db, ann, '2026-12-02', true);
	setMarkedComplete(db, ben, '2026-12-01', true);

	const summary = sum('2026-12-01', '2026-12-26');

	expect(summary.figuresForMarkedCompleteDays).toBe(
		'No logged day in this period is marked complete'
	);
	expect(summary.figuresForAllLoggedDays).toMatchObject({ days: 1 });
	expect(JSON.stringify(Object.values(summary.notes))).not.toMatch(
		/incomplete|partial|not finished|unfinished/i
	);
});

test('today counts like any other day once it is marked complete', () => {
	goal('2026-12-01', 2000);
	eat('2026-12-25', { calories: 1000 });
	eat('2026-12-26', { calories: 3000 });
	setMarkedComplete(db, ann, '2026-12-26', true);

	const summary = sum('2026-12-25', '2026-12-31');

	expect(summary).not.toHaveProperty('today');
	expect(summary.days).toEqual({ counted: 2, logged: 2, nothingLogged: 0 });
	expect(summary.latestLoggedDays.map(({ date }) => date)).toEqual(['2026-12-25', '2026-12-26']);
	expect(summary.figuresForAllLoggedDays).toMatchObject({
		averagePerDay: { calories: { value: 2000 } },
		daysAgainstGoal: { calories: { over: 1, under: 1 } }
	});
	expect(summary.figuresForMarkedCompleteDays).toMatchObject({ days: 1 });
	expect(summary.notes.join()).not.toMatch(/apart/);
});

test('only the latest 31 days are listed, and the figures still cover the rest', () => {
	for (let day = 1; day <= 31; day++) {
		eat(`2026-10-${String(day).padStart(2, '0')}`, { calories: 100 });
	}
	const month = sum('2026-10-01', '2026-10-31');
	expect(month.latestLoggedDays).toHaveLength(31);
	expect(month.notes).toEqual([]);

	eat('2026-09-29', { calories: 1700 });
	eat('2026-09-30', { calories: 1500 });
	const { latestLoggedDays, figuresForAllLoggedDays, notes } = sum('2026-09-01', '2026-10-31');

	expect(latestLoggedDays).toHaveLength(31);
	expect(latestLoggedDays[0].date).toBe('2026-10-01');
	expect(figuresForAllLoggedDays).toMatchObject({
		days: 33,
		averagePerDay: { calories: { value: 190.91 } }
	});
	expect(notes.join()).toMatch(/left out of the list: 2\./);
});

test('a period that ends before it starts is refused', () => {
	expect(summaryInput.safeParse({ from: '2026-12-02', to: '2026-12-01' }).success).toBe(false);
	expect(summaryInput.safeParse({ from: '2026-12-01', to: '2026-12-01' }).success).toBe(true);
});
