import { error, fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { findEntry, removeEntry, updateEntry, type Meal } from '#lib/server/log/entries.ts';
import { NUTRIENTS, type Nutrition } from '#lib/server/log/nutrition.ts';
import { readAmount } from '#lib/ui/food-unit.ts';
import { parseNumber } from '#lib/ui/format.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snacks'];

/** The person's own entry. Anyone else's is as good as missing. */
function ownEntry({ locals, params }: Pick<RequestEvent, 'locals' | 'params'>) {
	const entry = findEntry(getDb(), locals.user!.id, params.id);
	if (!entry) error(404, "That entry doesn't exist.");
	return entry;
}

export const load: PageServerLoad = (event) => {
	const entry = ownEntry(event);
	const { today, timeZone } = todayFor(
		getDb(),
		event.locals.user!.id,
		event.cookies.get(TIME_ZONE_COOKIE)
	);
	return { entry, today, timeZone, foodUnit: foodUnit(getDb(), event.locals.user!.id) };
};

export const actions: Actions = {
	async save(event) {
		const entry = ownEntry(event);
		const form = await event.request.formData();
		const field = (name: string) => String(form.get(name) ?? '').trim();
		/** Each field comes with what it showed, so that only what was typed counts as typed. */
		const typed = (name: string) => field(name) !== field(`shown-${name}`);

		const problems: Record<string, string> = {};
		const meal = MEALS.find((meal) => meal === field('meal'));
		if (!meal) problems.meal = 'Choose a meal.';

		let amount: number | undefined;
		if (entry.amount !== null && typed('amount')) {
			// Read in the unit the field was in, which may not be the person's any more.
			const unit = field('unit') === 'oz' ? 'oz' : 'g';
			const value = readAmount(field('amount'), entry.amountUnit!, unit);
			if (value === null || !(value > 0)) problems.amount = 'Enter an amount above 0.';
			else amount = value;
		}

		const nutrition: Partial<Nutrition> = {};
		for (const nutrient of NUTRIENTS) {
			if (!typed(nutrient)) continue;
			const value = parseNumber(field(nutrient));
			if (Number.isNaN(value)) problems[nutrient] = 'Enter a number, or leave it empty.';
			else nutrition[nutrient] = value;
		}

		if (Object.keys(problems).length > 0) return fail(400, { problems });

		updateEntry(getDb(), event.locals.user!.id, entry.id, { meal, amount, nutrition });
		backToDay(event, entry.day);
	},

	remove(event) {
		const entry = ownEntry(event);
		removeEntry(getDb(), event.locals.user!.id, entry.id);
		backToDay(event, entry.day);
	}
};

function backToDay({ locals, cookies }: RequestEvent, day: string): never {
	const { today } = todayFor(getDb(), locals.user!.id, cookies.get(TIME_ZONE_COOKIE));
	redirect(303, day === today ? '/' : `/?day=${day}`);
}
