import { error, fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { deleteMeal, findMeal } from '#lib/server/meals/index.ts';
import { deleteMealWithUndo, undoDelete } from '#lib/server/meals/undo.ts';
import { context } from '../context.ts';
import { save } from '../save.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

/** The person's own meal. Anyone else's is as good as missing. */
function ownMeal({ locals, params }: Pick<RequestEvent, 'locals' | 'params'>) {
	const meal = findMeal(getDb(), locals.user!.id, Number(params.id));
	if (!meal) error(404, "That meal doesn't exist.");
	return meal;
}

export const load: PageServerLoad = (event) => ({
	saved: ownMeal(event),
	...context(getDb(), event.locals.user!.id, event.cookies, event.url)
});

function goBack({ locals, cookies, url }: RequestEvent): never {
	redirect(303, context(getDb(), locals.user!.id, cookies, url).back);
}

export const actions: Actions = {
	async save(event) {
		const { id } = ownMeal(event);
		const failed = await save(getDb(), event.locals.user!.id, event.request, id);
		if (failed) return failed;
		goBack(event);
	},

	/** Without JavaScript, where there's nothing to offer Undo. */
	delete(event) {
		deleteMeal(getDb(), event.locals.user!.id, ownMeal(event).id);
		goBack(event);
	},

	/**
	 * Deletes, and gives the page what it needs to undo that. One that's already gone is fine, but
	 * there's nothing to undo.
	 */
	remove({ locals, params }) {
		return { undo: deleteMealWithUndo(getDb(), locals.user!.id, Number(params.id)) ?? null };
	},

	/** Puts back what `remove` deleted. The token says which meal, whatever the address says. */
	async restore({ locals, request }) {
		const token = String((await request.formData()).get('undo'));
		if (!undoDelete(getDb(), locals.user!.id, token)) {
			return fail(400, { message: "That can't be undone any more." });
		}
	}
};
