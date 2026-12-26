import { fail, redirect } from '@sveltejs/kit';
import { finishSignIn } from '#lib/server/auth/sign-in.ts';
import { getDb } from '#lib/server/db/index.ts';
import { acceptInvite, inviteState } from '#lib/server/invites/index.ts';
import type { Actions, PageServerLoad } from './$types';

const tokenIn = (url: URL) => url.searchParams.get('token') ?? '';

export const load: PageServerLoad = ({ url, locals, setHeaders }) => {
	// The token is in the address, so the browser mustn't pass the address on.
	setHeaders({ 'Referrer-Policy': 'no-referrer' });
	return { state: inviteState(getDb(), tokenIn(url)), signedInAs: locals.user?.username };
};

export const actions: Actions = {
	async default({ request, url, cookies, locals }) {
		// Someone with an account doesn't need another, so their click shouldn't use the link up.
		if (locals.user) redirect(303, '/');

		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const [username, email] = [read('username'), read('email')];

		const db = getDb();
		const result = await acceptInvite(db, tokenIn(url), {
			username,
			email,
			password: read('password')
		});
		if ('state' in result) return fail(410, { state: result.state });
		if ('problems' in result) return fail(400, { username, email, problems: result.problems });

		finishSignIn(db, cookies, result.user);
		redirect(303, '/');
	}
};
