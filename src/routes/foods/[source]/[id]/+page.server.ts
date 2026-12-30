import { error, fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { readFood } from '#lib/server/foods/form.ts';
import { deleteFood, ownFood, resetFix, saveFix, updateFood } from '#lib/server/foods/manage.ts';
import { foodFinder } from '#lib/server/foods/search.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { isMeal } from '#lib/ui/meals.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

type Event = Pick<RequestEvent, 'locals' | 'params' | 'url'>;

/** The food this person may change. Anything else is refused. */
function changeable({ locals, params }: Event) {
	const db = getDb();
	const userId = locals.user!.id;
	const id = Number(params.id);

	if (params.source === 'cofid') error(403, "CoFID foods can't be changed.");
	if (params.source === 'usda') error(403, "USDA foods can't be changed.");
	if (params.source === 'off') {
		const food = foodFinder(db, userId)('off', id);
		if (food) return { kind: 'off' as const, userId, id, food };
	}
	if (params.source === 'created') {
		const food = ownFood(db, userId, id);
		if (food) return { kind: 'created' as const, userId, id, food };
		if (foodFinder(db, userId)('created', id)) {
			error(403, 'Only whoever created this food can change it.');
		}
	}
	error(404, "That food doesn't exist.");
}

/**
 * The day and meal of the Add food screen this was opened from, if it was. They're checked here,
 * so the address made from them can only be that screen.
 */
function from({ url }: Event) {
	const day = url.searchParams.get('day');
	const meal = url.searchParams.get('meal');
	if (!isMeal(meal)) return null;
	return { meal, day: day && isDay(day) ? day : null };
}

/** That screen's query, with the food open if there's one to open. */
function addQuery(to: NonNullable<ReturnType<typeof from>>, food?: string) {
	const query = new URLSearchParams({ meal: to.meal });
	if (to.day) query.set('day', to.day);
	if (food) query.set('food', food);
	return `?${query}`;
}

/** Back to where they came from. */
function leave(event: Event, food?: string): never {
	const to = from(event);
	redirect(303, to ? `/add${addQuery(to, food)}` : '/foods');
}

export const load: PageServerLoad = (event) => {
	const { kind, id, food } = changeable(event);
	const to = from(event);
	return {
		kind,
		food,
		/** Kept on the form actions, so that saving goes back too. */
		keep: to ? addQuery(to).replace('?', '&') : '',
		back: to ? addQuery(to, `${kind}-${id}`) : null
	};
};

export const actions: Actions = {
	async save(event) {
		const { kind, userId, id, food } = changeable(event);
		const read = readFood(await event.request.formData(), food);
		if ('problems' in read) return fail(400, { problems: read.problems });

		const db = getDb();
		const saved =
			kind === 'off'
				? saveFix(db, userId, id, read.values)
				: updateFood(db, userId, id, read.values);
		if (!saved) error(404, "That food doesn't exist.");
		leave(event, `${kind}-${id}`);
	},

	reset(event) {
		const { kind, userId, id } = changeable(event);
		if (kind !== 'off') error(400, 'Only an Open Food Facts food has original values.');
		resetFix(getDb(), userId, id);
		leave(event, `${kind}-${id}`);
	},

	delete(event) {
		const { kind, userId, id } = changeable(event);
		if (kind !== 'created') error(403, "Open Food Facts foods can't be deleted.");
		deleteFood(getDb(), userId, id);
		leave(event);
	}
};
