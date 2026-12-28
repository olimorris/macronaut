import { fail, redirect } from '@sveltejs/kit';
import { changeUsername } from '#lib/server/auth/accounts.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({ username: locals.user!.username });

export const actions: Actions = {
	async default({ request, locals }) {
		const username = String((await request.formData()).get('username') ?? '');
		// Only ever the account that's signed in, whatever else the form says.
		const problem = changeUsername(getDb(), locals.user!.id, username);
		if (problem) return fail(400, { username, problem });
		redirect(303, '/settings');
	}
};
