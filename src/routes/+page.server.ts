import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { setMarkedComplete } from '#lib/server/log/complete.ts';
import { updateEntry } from '#lib/server/log/entries.ts';
import { deleteEntry, undoDelete } from '#lib/server/log/undo.ts';
import { loadDay } from '#lib/server/offline/days.ts';
import { isMeal } from '#lib/ui/meals.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

/** A page left open can outlast its account, if someone else signs in from another tab. */
const SOMEONE_ELSE = 'Someone else is signed in now. Reload the page.';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));

	const asked = url.searchParams.get('day');
	const day = asked && isDay(asked) ? asked : now.today;
	return {
		account: String(userId),
		...loadDay(db, userId, day, now)
	};
};

export const actions: Actions = {
	/** Marks a day complete, or not, whichever `complete` says. So it can be sent again. */
	async mark({ locals, cookies, request }) {
		const db = getDb();
		const userId = locals.user!.id;
		const form = await request.formData();
		if (form.get('account') !== String(userId)) {
			return fail(400, { message: SOMEONE_ELSE });
		}

		const day = String(form.get('day'));
		const complete = form.get('complete') === 'true';
		const { today } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));
		// Travelling west can leave a mark on what's now tomorrow, so that can still be undone.
		if (!isDay(day) || (complete && day > today)) {
			return fail(400, { message: "That day can't be marked complete." });
		}
		setMarkedComplete(db, userId, day, complete);
	},

	/**
	 * Moves an entry to the end of another meal of its day. To undo a move, `order` has the old meal's
	 * entry IDs, and the entry goes back to its place among them.
	 */
	async move({ locals, request }) {
		const userId = locals.user!.id;
		const form = await request.formData();
		const refuse = (message: string) => fail(400, { message });
		if (form.has('account') && form.get('account') !== String(userId)) {
			return refuse(SOMEONE_ELSE);
		}

		const meal = form.get('meal');
		if (!isMeal(meal)) return refuse("That isn't a meal.");
		const order = form.has('order') ? form.getAll('order').map(String) : undefined;
		if (!updateEntry(getDb(), userId, String(form.get('id')), { meal, order })) {
			return refuse("That food isn't in your log any more.");
		}
	},

	/**
	 * Deletes an entry, and gives the page what it needs to undo that. One that's already gone is
	 * fine, but there's nothing to undo.
	 */
	async remove({ locals, request }) {
		const userId = locals.user!.id;
		const form = await request.formData();
		if (form.get('account') !== String(userId)) return fail(400, { message: SOMEONE_ELSE });
		return { undo: deleteEntry(getDb(), userId, String(form.get('id'))) ?? null };
	},

	/** Puts back what `remove` deleted. */
	async restore({ locals, request }) {
		const userId = locals.user!.id;
		const form = await request.formData();
		if (form.get('account') !== String(userId)) return fail(400, { message: SOMEONE_ELSE });
		if (!undoDelete(getDb(), userId, String(form.get('undo')))) {
			return fail(400, { message: "That can't be undone any more." });
		}
	}
};
