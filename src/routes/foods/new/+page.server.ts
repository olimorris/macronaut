import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { readFood } from '#lib/server/foods/form.ts';
import { createFood } from '#lib/server/foods/manage.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	async default({ locals, request }) {
		const read = readFood(await request.formData());
		if ('problems' in read) return fail(400, { problems: read.problems });

		createFood(getDb(), locals.user!.id, read.values);
		redirect(303, '/foods');
	}
};
