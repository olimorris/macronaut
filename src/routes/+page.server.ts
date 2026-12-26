import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { isDay } from '#lib/server/goals/days.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { setMarkedComplete } from '#lib/server/log/complete.ts';
import { loadDay } from '#lib/server/offline/days.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));

	const asked = url.searchParams.get('day');
	return {
		account: String(userId),
		...loadDay(db, userId, asked && isDay(asked) ? asked : now.today, now)
	};
};

export const actions: Actions = {
	/** Marks a day complete, or not, whichever `complete` says. So it can be sent again. */
	async mark({ locals, cookies, request }) {
		const db = getDb();
		const userId = locals.user!.id;
		const form = await request.formData();
		// A page left open can outlast its account, if someone else signs in from another tab.
		if (form.get('account') !== String(userId)) {
			return fail(400, { message: 'Someone else is signed in now. Reload the page.' });
		}

		const day = String(form.get('day'));
		const complete = form.get('complete') === 'true';
		const { today } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE));
		// Travelling west can leave a mark on what's now tomorrow, so that can still be undone.
		if (!isDay(day) || (complete && day > today)) {
			return fail(400, { message: "That day can't be marked complete." });
		}
		setMarkedComplete(db, userId, day, complete);
	}
};
