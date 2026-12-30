import { expect, test } from 'vitest';
import { withMoves, type Moved } from '#lib/ui/drag-moves.ts';
import { emptyDay, without, withWaiting, type Waiting } from './waiting.ts';

const TODAY = '2026-12-26';
const LOADED = 1000;

const waiting = (id: string, changes: Partial<Waiting> = {}, calories: number | null = 100) =>
	({
		id,
		account: '1',
		day: TODAY,
		meal: 'lunch',
		place: 1,
		state: 'waiting',
		food: null,
		values: {
			...{ name: id, amount: null, amountUnit: null, isEstimate: false },
			...{ calories, protein: 1, carbs: 2, fat: 3 },
			...{ saturatedFat: null, sugar: 5, fibre: 0, salt: 0.5, alcohol: 2, caffeine: null }
		},
		...changes
	}) satisfies Waiting;

/** Today, with a 200 kcal lunch the server has. It has 4 g of sugar and 1 g of salt. */
function loaded() {
	const day = emptyDay(TODAY, TODAY, undefined);
	const values = { calories: 200, protein: 10, carbs: 20, fat: 5 };
	const added = { addedByAi: false, isEstimate: false };
	const stew = { id: 'stew', name: 'Stew', amount: null, amountUnit: null, ...values, ...added };
	day.meals[1].entries = [stew];
	day.meals[1].calories = { value: 200, incomplete: false };
	day.totals.calories = { value: 200, incomplete: false };
	day.totals.sugar = { value: 4, incomplete: false };
	day.totals.salt = { value: 1, incomplete: false };
	day.week[6] = { day: TODAY, calories: 200, incomplete: false, logged: true };
	return day;
}

const names = (day: ReturnType<typeof withWaiting>) =>
	day.meals.flatMap((meal) => meal.entries.map((entry) => entry.id));

test('its values join the meal, the day and the chart, and an unknown one makes them incomplete', () => {
	const day = withWaiting(loaded(), [waiting('soup'), waiting('tea', {}, null)], LOADED);

	expect(names(day)).toEqual(['stew', 'soup', 'tea']);
	expect(day.meals[1].calories).toEqual({ value: 300, incomplete: true });
	expect(day.totals.calories).toEqual({ value: 300, incomplete: true });
	expect(day.totals.sugar).toEqual({ value: 14, incomplete: false });
	expect(day.totals.saturatedFat.incomplete).toBe(true);
	expect(day.week[6]).toMatchObject({ calories: 300, incomplete: true });
});

test('one the server already has is only counted once', () => {
	const day = withWaiting(loaded(), [waiting('stew', { triedAt: 1 })], LOADED);

	expect(names(day)).toEqual(['stew']);
	expect(day.totals.calories.value).toBe(200);
	expect(day.meals[1].entries[0].waiting).toBeUndefined();
});

test('a sent one shows, without its label, only until the day has been loaded since', () => {
	const sent = (settledAt: number) => waiting('soup', { state: 'sent', triedAt: 1, settledAt });
	const before = withWaiting(loaded(), [sent(LOADED + 1)], LOADED);

	expect(names(before)).toEqual(['stew', 'soup']);
	expect(before.meals[1].entries[1].waiting).toBeUndefined();
	// Someone may have removed it on another device since.
	expect(names(withWaiting(loaded(), [sent(LOADED - 1)], LOADED))).toEqual(['stew']);
});

test("one being removed is taken out of what the server's copy added", () => {
	const day = withWaiting(loaded(), [waiting('stew', { state: 'removing' })], LOADED);

	expect(names(day)).toEqual([]);
	expect(day.totals.calories.value).toBe(0);
	expect(day.totals.salt.value).toBe(0.5);
	expect(day.week[6]).toMatchObject({ calories: 0, logged: false });
});

test('today joins the average only while it is marked complete, whichever day is open', () => {
	const average = (open: string, todayMarkedComplete: boolean) => {
		const newest = { ...loaded(), todayMarkedComplete };
		newest.week[5] = { day: '2026-12-25', calories: 600, incomplete: false, logged: true };
		const day = open === TODAY ? newest : emptyDay(open, TODAY, newest);
		return withWaiting(day, [waiting('soup')], LOADED).average?.calories;
	};

	for (const open of [TODAY, '2026-12-01']) {
		expect(average(open, false), open).toBe(600);
		// Today is 200 on the server and 100 waiting.
		expect(average(open, true), open).toBe(450);
	}
});

test('marking today complete does not count it while nothing is logged', () => {
	const day = { ...loaded(), todayMarkedComplete: true };
	expect(withWaiting(day, [waiting('stew', { state: 'removing' })], LOADED).average).toBeNull();
});

test("a mark on the last day saved isn't taken for one on a new today", () => {
	const newest = { ...loaded(), markedComplete: true, todayMarkedComplete: true };
	const day = emptyDay('2026-12-27', '2026-12-27', newest);

	expect(day).toMatchObject({ markedComplete: false, todayMarkedComplete: false });
});

test("on the chart's other days, one that may be in the total already isn't added again", () => {
	const yesterday = { day: '2026-12-25' };
	const mine = [
		waiting('never sent', yesterday),
		waiting('sent before loading', { ...yesterday, triedAt: LOADED - 1 })
	];
	const day = withWaiting(loaded(), mine, LOADED);

	expect(day.week[5]).toMatchObject({ calories: 100, logged: true });
	expect(day.average).toEqual({ calories: 100, incomplete: false });
	expect(names(day)).toEqual(['stew']);
});

/** As a version of the app from before alcohol and caffeine saved it. */
function older(id: string, changes: Partial<Waiting> = {}): Waiting {
	const entry: Waiting = { ...waiting(id), ...changes };
	const { values } = entry as { values: Partial<Waiting['values']> };
	delete values.alcohol;
	delete values.caffeine;
	return entry;
}

test('one saved by an older version counts its alcohol and caffeine as unknown, not as NaN', () => {
	const day = withWaiting(loaded(), [older('soup'), waiting('beer')], LOADED);

	expect(day.totals.alcohol).toEqual({ value: 2, incomplete: true });
	expect(day.totals.caffeine).toEqual({ value: 0, incomplete: true });
	expect(day.totals.sugar).toEqual({ value: 14, incomplete: false });
	expect(day.totals.calories).toEqual({ value: 400, incomplete: false });
});

test('a day with nothing left on it is missing nothing', () => {
	const today = loaded();
	today.totals.alcohol = { value: 0, incomplete: true };

	const day = withWaiting(today, [older('stew', { state: 'removing' })], LOADED);

	expect(day.totals.alcohol).toEqual({ value: 0, incomplete: false });
});

test('one the server had before it was moved here shows once, in its new meal', () => {
	const moved = waiting('stew', { meal: 'dinner', triedAt: 1, sentTo: ['lunch'] }, 200);
	const meals = (entry: Waiting) =>
		withWaiting(loaded(), [entry], LOADED).meals.map(({ entries }) => entries.map(({ id }) => id));

	expect(meals(moved)).toEqual([[], [], ['stew'], []]);
	expect(withWaiting(loaded(), [moved], LOADED).totals.calories.value).toBe(200);
	// Moved on the server since it was sent, and loaded after that.
	const sent: Waiting = { ...moved, state: 'sent', sentTo: ['lunch', 'dinner'] };
	expect(meals({ ...sent, settledAt: LOADED + 1 })).toEqual([[], [], ['stew'], []]);
	expect(meals({ ...sent, settledAt: LOADED - 1 })).toEqual([[], ['stew'], [], []]);
});

test('a food that moves goes after the saved ones and before those still waiting', () => {
	const day = loaded();
	day.meals[0].entries = [{ ...day.meals[1].entries[0], id: 'toast' }];
	const shown = withWaiting(day, [waiting('soup')], LOADED);
	const ids = (moves: Moved[]) =>
		withMoves(shown, moves, LOADED).meals[1].entries.map(({ id }) => id);

	expect(ids([{ id: 'toast', to: 'lunch' }])).toEqual(['stew', 'toast', 'soup']);
	const undone = { id: 'stew', to: 'lunch', orderToRestore: ['stew', 'soup'] } as const;
	expect(
		ids([
			{ id: 'stew', to: 'dinner' },
			{ ...undone, orderToRestore: [...undone.orderToRestore] }
		])
	).toEqual(['stew', 'soup']);
	expect(ids([{ id: 'toast', to: 'lunch', settledAt: LOADED - 1 }])).toEqual(['stew', 'soup']);
});

test('one put back in its place shows there, even once those around it have been sent', () => {
	const back = waiting('soup', { order: ['soup', 'stew', 'tea'] });

	expect(names(withWaiting(loaded(), [back, waiting('tea', { place: 2 })], LOADED))).toEqual([
		'soup',
		'stew',
		'tea'
	]);
	expect(names(withWaiting(loaded(), [{ ...back, order: ['stew', 'soup'] }], LOADED))).toEqual([
		'stew',
		'soup'
	]);
});

test('one being deleted from the server is taken out of the meal, the day and the chart', () => {
	const day = withWaiting(loaded(), [waiting('soup')], LOADED);

	const left = without(day, ['stew']);
	expect(names(left)).toEqual(['soup']);
	expect(left.meals[1].calories.value).toBe(100);
	expect(left.totals.calories.value).toBe(100);
	expect(left.week[6]).toMatchObject({ calories: 100, logged: true });

	const none = without(day, ['stew', 'soup']);
	expect(none.totals.saturatedFat).toEqual({ value: 0, incomplete: false });
	expect(none.week[6]).toMatchObject({ calories: 0, logged: false });
});
