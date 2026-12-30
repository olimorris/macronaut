import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { readFood } from '#lib/server/foods/form.ts';
import { createFood } from '#lib/server/foods/manage.ts';
import { foodFinder, searchFoods } from '#lib/server/foods/search.ts';
import { ingredientSources } from '#lib/server/foods/sources.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { addLogEntry, copyEntries, findEntry, removeEntry } from '#lib/server/log/entries.ts';
import { eaten, isFoodSource, lastAmount } from '#lib/server/log/foods.ts';
import { oftenFoods, withLast } from '#lib/server/log/often.ts';
import { logMeal, mealsToLog } from '#lib/server/meals/index.ts';
import {
	lookUp,
	NoAnswer,
	refresh,
	searchOpenFoodFacts
} from '#lib/server/open-food-facts/index.ts';
import { loadDay } from '#lib/server/offline/days.ts';
import { listRecipes } from '#lib/server/recipes/index.ts';
import { readBarcode } from '#lib/ui/barcode.ts';
import { parseNumber } from '#lib/ui/format.ts';
import { isMeal } from '#lib/ui/meals.ts';
import { TYPED_IN, type Nutrition } from '#lib/ui/nutrition.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));
	const { today, timeZone } = now;
	const asked = url.searchParams.get('day');
	const day = asked && isDay(asked) ? asked : today;
	const meal = url.searchParams.get('meal');

	const find = foodFinder(db, userId);
	// A food to open the amount panel on, such as "created-5", after editing or fixing it.
	const [source, foodId] = (url.searchParams.get('food') ?? '').split('-');
	const picked = find(source, Number(foodId));

	return {
		account: String(userId),
		picked: picked ? withLast(db, userId, picked) : null,
		timeZone,
		today,
		day,
		/** The day's totals, shown beside this screen on a folding phone opened on its side. */
		summary: loadDay(db, userId, day, now),
		/** Null to have the device pick one from its own clock. */
		meal: isMeal(meal) ? meal : null,
		// Every meal's, so that changing the meal doesn't wait for the server.
		often: oftenFoods(db, userId),
		meals: mealsToLog(db, userId),
		/** As the foods they're logged as, with a portion's weight in `portions`. */
		recipes: listRecipes(db, userId).flatMap(({ id }) => {
			const food = find('recipe', id);
			return food ? [withLast(db, userId, food)] : [];
		})
	};
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const refuse = (message: string) => fail(400, { message });

/** Says plainly why Open Food Facts didn't answer, so that it isn't taken for "not found". */
async function orWhyNot<T>(ask: Promise<T>) {
	try {
		return await ask;
	} catch (error) {
		if (!(error instanceof NoAnswer)) throw error;
		return error.reason === 'limited'
			? fail(429, { message: 'Too many requests to Open Food Facts. Try again in a minute.' })
			: fail(503, { message: "Open Food Facts isn't answering. Try again later." });
	}
}

/** A form field as trimmed text. */
const reader = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim();

/** The day and meal that entries are added to. */
function target(form: FormData) {
	const field = reader(form);
	const day = field('day');
	const meal = field('meal');
	return isDay(day) && isMeal(meal) ? { day, meal } : undefined;
}

/**
 * A page left open can outlast its account, if someone else signs in from another tab. Pages say
 * whose they are, so that nothing is added to the wrong person's log.
 */
const isForSomeoneElse = (form: FormData, userId: number) =>
	form.has('account') && form.get('account') !== String(userId);

const SOMEONE_ELSE = 'Someone else is signed in now. Reload the page.';

export const actions: Actions = {
	async search({ locals, request }) {
		const field = reader(await request.formData());
		// The recipe editor searches for ingredients, which can't be recipes.
		const sources = field('ingredients') ? ingredientSources : undefined;
		const db = getDb();
		const userId = locals.user!.id;
		const foods = searchFoods(db, userId, field('q'), {
			sources,
			loggedFirst: true,
			countryAfter: 'head'
		});
		return { foods: foods.map((food) => withLast(db, userId, food)) };
	},

	/**
	 * Finds a food by its barcode, with the amount the person last logged of it, if they have. No food
	 * means that nobody has it, Open Food Facts included.
	 */
	async lookup({ locals, request }) {
		const field = reader(await request.formData());
		const barcode = readBarcode(field('barcode'));
		if (!barcode) return refuse("That isn't a barcode. Check the digits, then try again.");

		const offOnly = field('source') === 'off';
		const db = getDb();
		return orWhyNot(
			lookUp(db, locals.user!.id, barcode, { offOnly }).then((food) => {
				const amount = food ? lastAmount(db, locals.user!.id, food) : undefined;
				return { food, barcode, ...(amount !== undefined && { amount }) };
			})
		);
	},

	/**
	 * Searches Open Food Facts itself. The search box asks for it when someone presses Enter or its
	 * button, and by itself once words that Macronaut has no match for have stopped changing.
	 */
	async searchOff({ request }) {
		const words = reader(await request.formData())('q').slice(0, 100);
		if (!words) return refuse('Type what to search for.');
		return orWhyNot(searchOpenFoodFacts(words).then((matches) => ({ matches })));
	},

	/** Updates a saved Open Food Facts food for everyone, and returns it. */
	async refresh({ locals, request }) {
		const id = Number(reader(await request.formData())('foodId'));
		return orWhyNot(
			refresh(getDb(), locals.user!.id, id).then((food) =>
				food ? { food } : refuse("Open Food Facts doesn't have this food any more.")
			)
		);
	},

	/** Creates a food, and returns it so that an amount of it can be chosen. */
	async create({ locals, request }) {
		const db = getDb();
		const userId = locals.user!.id;
		const read = readFood(await request.formData());
		if ('problems' in read) return fail(400, { problems: read.problems });

		const id = createFood(db, userId, read.values);
		return { food: foodFinder(db, userId)('created', id)! };
	},

	/** Adds a food, or typed-in values. Its ID comes from the device. */
	async add({ locals, request }) {
		const db = getDb();
		const userId = locals.user!.id;
		const form = await request.formData();
		const field = reader(form);
		if (isForSomeoneElse(form, userId)) return refuse(SOMEONE_ELSE);

		const to = target(form);
		const id = field('id');
		if (!to || !UUID.test(id)) return refuse("That couldn't be added.");
		// Sent before, and the answer was lost. Its food may have been deleted since.
		if (findEntry(db, userId, id)) return;
		const entry = { id, userId, ...to, addedBy: 'person', isEstimate: false } as const;

		if (form.has('source')) {
			const source = field('source');
			const foodId = Number(field('foodId'));
			const amount = Number(field('amount'));
			const food = isFoodSource(source) ? foodFinder(db, userId)(source, foodId) : undefined;
			if (!isFoodSource(source) || !food) return refuse("That food doesn't exist any more.");
			if (!(amount > 0 && Number.isFinite(amount))) return refuse('Enter an amount above 0.');

			addLogEntry(db, { ...entry, ...eaten(food, amount) });
		} else {
			const typed = Object.fromEntries(
				TYPED_IN.map((nutrient) => [nutrient, parseNumber(field(nutrient))])
			) as Pick<Nutrition, (typeof TYPED_IN)[number]>;
			if (typed.calories === null || Object.values(typed).some(Number.isNaN)) {
				return refuse('Enter calories, and numbers only.');
			}
			addLogEntry(db, { ...entry, name: field('name') || null, ...typed });
		}
	},

	/** `from` and `id` come in pairs: each entry to copy, and the copy's ID. */
	async copy({ locals, request }) {
		const form = await request.formData();
		if (isForSomeoneElse(form, locals.user!.id)) return refuse(SOMEONE_ELSE);
		const to = target(form);
		const ids = form.getAll('id').map(String);
		const from = form.getAll('from').map(String);
		if (
			!to ||
			ids.length === 0 ||
			ids.length !== from.length ||
			!ids.every((id) => UUID.test(id))
		) {
			return refuse("That couldn't be copied.");
		}

		const copies = ids.map((id, index) => ({ id, from: from[index] }));
		if (!copyEntries(getDb(), locals.user!.id, { ...to, copies })) {
			return refuse('Those entries have changed. Reload the page and try again.');
		}
	},

	/**
	 * `from` and `id` come in pairs: each item of the saved meal `saved`, and its entry's ID. Only for
	 * a browser that can't keep entries to send. The others use `/api/entries`.
	 */
	async saved({ locals, request }) {
		const form = await request.formData();
		if (isForSomeoneElse(form, locals.user!.id)) return refuse(SOMEONE_ELSE);
		const to = target(form);
		const ids = form.getAll('id').map(String);
		const from = form.getAll('from').map(Number);
		if (
			!to ||
			ids.length === 0 ||
			ids.length !== from.length ||
			!ids.every((id) => UUID.test(id))
		) {
			return refuse("That couldn't be added.");
		}

		const entries = ids.map((id, index) => ({ id, from: from[index] }));
		const savedId = Number(reader(form)('saved'));
		const problem = logMeal(getDb(), locals.user!.id, { ...to, savedId, entries });
		if (problem) return refuse(problem);
	},

	/** Removing one that's already gone is fine, so this can be sent again. */
	async undo({ locals, request }) {
		const form = await request.formData();
		if (isForSomeoneElse(form, locals.user!.id)) return refuse(SOMEONE_ELSE);
		for (const id of form.getAll('id')) removeEntry(getDb(), locals.user!.id, String(id));
	}
};
