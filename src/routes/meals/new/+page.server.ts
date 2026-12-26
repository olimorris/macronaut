import { redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { itemsFromEntries } from '#lib/server/meals/index.ts';
import { context } from '../context.ts';
import { save } from '../save.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies, url }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const at = context(db, userId, cookies, url);
	/** True from "Save as a meal" on Today, which fills the editor with what's logged there. */
	const fromToday = url.searchParams.get('from') === 'today' && at.meal !== null;
	return {
		...at,
		fromToday,
		items: fromToday ? itemsFromEntries(db, userId, at.day, at.meal!) : []
	};
};

export const actions: Actions = {
	async default({ locals, cookies, request, url }) {
		const db = getDb();
		const userId = locals.user!.id;
		const failed = await save(db, userId, request);
		if (failed) return failed;

		const { day, today, meal } = context(db, userId, cookies, url);
		// Back to where they came from.
		if (url.searchParams.get('from') === 'today') {
			redirect(303, day === today ? '/' : `/?day=${day}`);
		}
		redirect(303, `/meals?day=${day}${meal ? `&meal=${meal}` : ''}`);
	}
};
