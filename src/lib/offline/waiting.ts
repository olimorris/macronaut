/** Entries logged on this device, and how they show in a day the server or the device already has. */
import type { FoodResult } from '#lib/server/foods/search.ts';
import type { FoodRef } from '#lib/server/log/foods.ts';
import type { DayData } from '#lib/server/offline/days.ts';
import { placeBack } from '#lib/ui/meal-order.ts';
import { MEAL_LABELS, MEALS, type Meal } from '#lib/ui/meals.ts';
import { NUTRIENTS, total, type Nutrition } from '#lib/ui/nutrition.ts';
import { portionOf } from '#lib/ui/portion.ts';
import { dayAfter } from './moment.ts';

/** Something to log, with all it takes to send it later, whatever has changed by then. */
export interface ToLog {
	/** Null for typed-in values. `kept` is for one from a saved meal: see `src/lib/server/log/sent.ts`. */
	food: (FoodRef & { kept: boolean }) | null;
	/**
	 * What shows until it's sent. For a food, the server works them out again. One saved by an older
	 * version of the app has no alcohol or caffeine here, which is the same as unknown.
	 */
	values: Nutrition & {
		name: string | null;
		amount: number | null;
		amountUnit: 'g' | 'ml' | null;
		isEstimate: boolean;
	};
}

/**
 * An entry on this device. People's phones hold these from older versions of the app, so only add
 * fields, and only optional ones.
 */
export interface Waiting extends ToLog {
	/** The ID of the log entry, on the server too. */
	id: string;
	/** Whose it is. It's never shown to anyone else, or sent as anyone else. */
	account: string;
	day: string;
	meal: Meal;
	/** Puts them in order. It's when they were added, or moved to another meal. */
	place: number;
	/** The meals it has been sent under. The server may have it in any of them. */
	sentTo?: Meal[];
	/**
	 * Set if a move or a delete was undone: the IDs in its meal, in order, from when it was there before. If the
	 * server has it already, that's how it finds its place again.
	 */
	order?: string[];
	/**
	 * `sent` and `removed` are done with. They're kept until the days on the device are newer than
	 * that, because those days wouldn't have the change.
	 */
	state: 'waiting' | 'refused' | 'removing' | 'sent' | 'removed';
	/** When it was first sent. From then on, the server may have it. */
	triedAt?: number;
	/** When the server answered, for `sent` and `removed`. */
	settledAt?: number;
	/** Why it was refused. */
	problem?: { message: string; gone: boolean };
}

export const toLog = (food: FoodResult, amount: number): ToLog => ({
	food: { source: food.source as FoodRef['source'], foodId: food.id, kept: false },
	values: { ...portionOf(food, amount), isEstimate: false }
});

/** The values for another amount. Unknown ones stay unknown. */
export function valuesFor(values: ToLog['values'], amount: number): ToLog['values'] {
	if (!values.amount) return values;
	const scaled = { ...values, amount };
	for (const nutrient of NUTRIENTS) {
		// Older versions of the app saved entries without the newer nutrients.
		const value = values[nutrient] ?? null;
		if (value !== null) scaled[nutrient] = (value * amount) / values.amount;
	}
	return scaled;
}

/** Not on the server yet, as far as anyone knows. */
export const isUnsent = ({ state }: Waiting) => state === 'waiting' || state === 'refused';

/** Whether it's missing from what was loaded then, going by its state alone. */
export const showsSince = (entry: Waiting, loadedAt: number) =>
	isUnsent(entry) || (entry.state === 'sent' && entry.settledAt! > loadedAt);

/** Every meal it was sent under. One tried by an older version has only had one meal. */
export const mealsSentTo = ({ sentTo, triedAt, meal }: Waiting): Meal[] =>
	sentTo ?? (triedAt ? [meal] : []);

type Meals = DayData['meals'][number];
export type ShownEntry = Meals['entries'][number] & {
	/** Set until it has been sent. */
	waiting?: Waiting;
};
export type ShownDay = Omit<DayData, 'meals'> & {
	meals: (Omit<Meals, 'entries'> & { entries: ShownEntry[] })[];
};

/**
 * A day with one person's entries from this device added. `loadedAt` is when the day was asked for:
 * it can't have anything that was sent later.
 */
export function withWaiting(data: DayData, mine: Waiting[], loadedAt: number): ShownDay {
	if (mine.length === 0) return data;

	const stored = new Set(data.meals.flatMap((meal) => meal.entries.map((entry) => entry.id)));
	const gone = new Map(
		mine
			.filter(({ id, state }) => stored.has(id) && (state === 'removing' || state === 'removed'))
			.map((entry) => [entry.id, entry])
	);
	const added = mine.filter(
		(entry) => entry.day === data.day && !stored.has(entry.id) && showsSince(entry, loadedAt)
	);
	// The server had these before they were moved here, and hasn't been told, or not by then.
	const moved = mine.filter(
		(entry) =>
			showsSince(entry, loadedAt) &&
			data.meals.some(
				({ meal, entries }) =>
					meal !== entry.meal &&
					mealsSentTo(entry).includes(meal) &&
					entries.some(({ id }) => id === entry.id)
			)
	);
	const elsewhere = new Set(moved.map(({ id }) => id));

	const meals = data.meals.map((meal) => {
		const entries: ShownEntry[] = meal.entries.filter(
			({ id }) => !gone.has(id) && !elsewhere.has(id)
		);
		for (const entry of mine) {
			if (entry.meal !== meal.meal || !(added.includes(entry) || moved.includes(entry))) continue;
			// Where the server will put it: last, because it gets it after everything it has now, unless
			// it was put back in its place.
			const at = entry.order ? placeBack(entries, entry.id, entry.order) : entries.length;
			entries.splice(at, 0, shown(entry));
		}
		return { ...meal, entries, calories: total(entries, 'calories') };
	});

	const everything = meals.flatMap((meal) => meal.entries);
	const totals = { ...data.totals };
	for (const nutrient of NUTRIENTS) {
		if (nutrient in ENTRY_NUTRIENTS) {
			totals[nutrient] = total(everything, nutrient as keyof typeof ENTRY_NUTRIENTS);
			continue;
		}
		// A day's entries don't come with these, so what's here is added to the server's total.
		const { value, incomplete } = data.totals[nutrient];
		const more = total(
			added.map((entry) => entry.values),
			nutrient
		);
		const less = total(
			[...gone.values()].map((entry) => entry.values),
			nutrient
		);
		totals[nutrient] = {
			value: Math.max(value + more.value - less.value, 0),
			// With nothing left on the day, nothing is missing.
			incomplete: everything.length > 0 && (incomplete || more.incomplete)
		};
	}

	const week = data.week.map((day) => {
		if (day.day === data.day) return bar(day, totals.calories, everything);
		// Only this day's totals are known, not its entries. So it leaves out any that could already
		// be in them, in place of counting one twice.
		const missing = mine.filter(
			(entry) =>
				entry.day === day.day &&
				(isUnsent(entry) || entry.state === 'sent') &&
				(!entry.triedAt || entry.triedAt > loadedAt)
		);
		if (missing.length === 0) return day;
		const { value, incomplete } = total(
			missing.map((entry) => entry.values),
			'calories'
		);
		return {
			...day,
			calories: day.calories + value,
			incomplete: day.incomplete || incomplete,
			logged: true
		};
	});

	return { ...data, meals, totals, week, average: average(week, data) };
}

/** A day's bar in the chart. */
const bar = (
	day: DayData['week'][number],
	{ value, incomplete }: DayData['totals']['calories'],
	entries: ShownEntry[]
) => ({ ...day, calories: value, incomplete, logged: entries.length > 0 });

/**
 * A day without some of its entries, which the server is deleting. The totals it can't work out from
 * the entries it has, such as fibre, only change once the day is loaded again.
 */
export function without(data: ShownDay, ids: string[]): ShownDay {
	const isGone = ({ id }: ShownEntry) => ids.includes(id);
	if (!data.meals.some(({ entries }) => entries.some(isGone))) return data;

	const meals = data.meals.map((meal) => {
		const entries = meal.entries.filter((entry) => !isGone(entry));
		return { ...meal, entries, calories: total(entries, 'calories') };
	});
	const left = meals.flatMap((meal) => meal.entries);
	const totals = { ...data.totals };
	for (const nutrient of NUTRIENTS) {
		if (nutrient in ENTRY_NUTRIENTS) {
			totals[nutrient] = total(left, nutrient as keyof typeof ENTRY_NUTRIENTS);
		} else if (left.length === 0) {
			totals[nutrient] = { value: 0, incomplete: false };
		}
	}
	const week = data.week.map((day) =>
		day.day === data.day ? bar(day, totals.calories, left) : day
	);
	return { ...data, meals, totals, week, average: average(week, data) };
}

/** The values each of a day's entries comes with. */
const ENTRY_NUTRIENTS = { calories: true, protein: true, carbs: true, fat: true };

function shown(entry: Waiting): ShownEntry {
	const { name, amount, amountUnit, calories, protein, carbs, fat, isEstimate } = entry.values;
	return {
		...{ id: entry.id, name, amount, amountUnit, calories, protein, carbs, fat },
		addedByAi: false,
		isEstimate,
		waiting: isUnsent(entry) ? entry : undefined
	};
}

/** As the server works it out, in `src/lib/server/offline/days.ts`. */
function average(
	week: DayData['week'],
	{ today, todayMarkedComplete }: Pick<DayData, 'today' | 'todayMarkedComplete'>
): DayData['average'] {
	const counted = week.filter((day) => day.logged && (day.day !== today || todayMarkedComplete));
	if (counted.length === 0) return null;
	return {
		calories: counted.reduce((sum, day) => sum + day.calories, 0) / counted.length,
		incomplete: counted.some((day) => day.incomplete)
	};
}

/** A day this device never loaded, to show entries in. `newest` is the last day it has. */
export function emptyDay(day: string, today: string, newest: DayData | undefined): DayData {
	// A target lasts until it's changed, so the latest one is the best guess for a later day.
	const { targets, hasGoal } =
		newest && day > newest.day
			? newest
			: { targets: { calories: null, protein: null, carbs: null, fat: null }, hasGoal: false };
	const nothing = { value: 0, incomplete: false };
	return {
		today,
		timeZone: newest?.timeZone ?? null,
		day,
		previous: dayAfter(day, -1)!,
		next: dayAfter(day, 1)!,
		// Nobody knows, so a page showing this day says nothing about it.
		markedComplete: false,
		todayMarkedComplete: newest?.today === today && newest.todayMarkedComplete,
		showEaten: newest?.showEaten ?? false,
		targets,
		hasGoal,
		totals: Object.fromEntries(
			NUTRIENTS.map((nutrient) => [nutrient, nothing])
		) as DayData['totals'],
		meals: MEALS.map((meal) => ({
			meal,
			label: MEAL_LABELS[meal],
			calories: nothing,
			entries: [],
			copy: []
		})),
		week:
			newest?.week ??
			Array.from({ length: 7 }, (_, index) => ({
				day: dayAfter(today, index - 6)!,
				calories: 0,
				incomplete: false,
				logged: false
			})),
		average: newest?.average ?? null,
		weight: newest?.weight ?? null,
		weightUnit: newest?.weightUnit ?? 'kg',
		foodUnit: newest?.foodUnit ?? 'g'
	};
}
