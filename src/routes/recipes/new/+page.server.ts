import { redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import { save } from '../save.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	foodUnit: foodUnit(getDb(), locals.user!.id)
});

export const actions: Actions = {
	async default({ locals, request }) {
		const saved = await save(getDb(), locals.user!.id, request);
		if (saved && 'failed' in saved) return saved.failed;
		redirect(303, `/recipes/${saved!.id}`);
	}
};
