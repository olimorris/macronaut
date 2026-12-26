import { fail, redirect } from '@sveltejs/kit';
import { hasAccounts } from '#lib/server/auth/accounts.ts';
import { waitMessage } from '#lib/server/auth/limits.ts';
import { endPendingSignIn, pendingUser } from '#lib/server/auth/pending.ts';
import { checkPassword, enterCode, finishSignIn } from '#lib/server/auth/sign-in.ts';
import { getDb } from '#lib/server/db/index.ts';
import { codeProblem } from '#lib/server/two-factor/manage.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies }) => {
	if (locals.user) redirect(303, '/');
	if (!hasAccounts(getDb())) redirect(303, '/setup');
	return { needsCode: pendingUser(getDb(), cookies) !== undefined };
};

export const actions: Actions = {
	async password(event) {
		const form = await event.request.formData();
		const login = String(form.get('login') ?? '');
		const password = String(form.get('password') ?? '');
		if (!login.trim() || !password) {
			return fail(400, { login, error: 'Enter your email or username, and your password.' });
		}

		const db = getDb();
		const result = await checkPassword(db, event, login, password);
		if ('wait' in result) return fail(429, { login, error: waitMessage(result.wait) });
		if ('wrong' in result) {
			return fail(400, { login, error: "That account and password don't match." });
		}

		const { needsCode } = finishSignIn(db, event.cookies, result.user);
		redirect(303, needsCode ? '/sign-in' : '/');
	},

	async code(event) {
		const form = await event.request.formData();
		const result = enterCode(getDb(), event, String(form.get('code') ?? ''));
		// Too long has passed since the password, so this shows the password form again.
		if ('expired' in result) redirect(303, '/sign-in');

		const error = codeProblem(result);
		if (error) return fail('wait' in result ? 429 : 400, { error });
		redirect(303, '/');
	},

	startAgain({ cookies }) {
		endPendingSignIn(getDb(), cookies);
		redirect(303, '/sign-in');
	}
};
