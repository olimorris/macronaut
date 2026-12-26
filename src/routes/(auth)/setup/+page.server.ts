import { fail, redirect } from '@sveltejs/kit';
import { hasAccounts } from '#lib/server/auth/accounts.ts';
import { createFirstAccount } from '#lib/server/auth/setup.ts';
import { finishSignIn } from '#lib/server/auth/sign-in.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	if (hasAccounts(getDb())) redirect(303, '/sign-in');
};

export const actions: Actions = {
	async default({ request, cookies }) {
		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const [code, username, email] = [read('code'), read('username'), read('email')];

		const db = getDb();
		const result = await createFirstAccount(db, {
			code,
			username,
			email,
			password: read('password')
		});
		if ('closed' in result) redirect(303, '/sign-in');
		if ('problems' in result) {
			return fail(400, { code, username, email, problems: result.problems });
		}

		finishSignIn(db, cookies, result.user);
		redirect(303, '/');
	}
};
