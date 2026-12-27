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
	return {
		...at,
		items: at.fromToday ? itemsFromEntries(db, userId, at.day, at.meal!) : []
	};
};

export const actions: Actions = {
	async default({ locals, cookies, request, url }) {
		const db = getDb();
		const userId = locals.user!.id;
		const failed = await save(db, userId, request);
		if (failed) return failed;

		redirect(303, context(db, userId, cookies, url).back);
	}
};
