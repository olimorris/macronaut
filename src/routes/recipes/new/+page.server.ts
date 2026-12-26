import { redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { save } from '../save.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	async default({ locals, request }) {
		const saved = await save(getDb(), locals.user!.id, request);
		if (saved && 'failed' in saved) return saved.failed;
		redirect(303, `/recipes/${saved!.id}`);
	}
};
