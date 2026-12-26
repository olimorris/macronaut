import { fail, redirect } from '@sveltejs/kit';
import { hasAccounts } from '#lib/server/auth/accounts.ts';
import { checkPassword, finishSignIn } from '#lib/server/auth/sign-in.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/');
	if (!hasAccounts(getDb())) redirect(303, '/setup');
};

export const actions: Actions = {
	async default(event) {
		const form = await event.request.formData();
		const login = String(form.get('login') ?? '');
		const password = String(form.get('password') ?? '');
		if (!login.trim() || !password) {
			return fail(400, { login, error: 'Enter your email or username, and your password.' });
		}

		const db = getDb();
		const result = await checkPassword(db, event, login, password);
		if ('wait' in result) {
			return fail(429, { login, error: `Too many wrong guesses. ${tryAgain(result.wait)}` });
		}
		if ('wrong' in result) {
			return fail(400, { login, error: "That account and password don't match." });
		}

		finishSignIn(db, event.cookies, result.user);
		redirect(303, '/');
	}
};

function tryAgain(wait: number) {
	const seconds = Math.ceil(wait / 1000);
	const [count, unit] = seconds < 60 ? [seconds, 'second'] : [Math.ceil(seconds / 60), 'minute'];
	return `Try again in ${count} ${unit}${count === 1 ? '' : 's'}.`;
}
