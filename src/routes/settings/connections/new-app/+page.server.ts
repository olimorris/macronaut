import { error, fail } from '@sveltejs/kit';
import { passwordHashOf } from '#lib/server/auth/accounts.ts';
import { getDb } from '#lib/server/db/index.ts';
import { MAX_NAME_LENGTH } from '#lib/server/keys/keys.ts';
import { addApp, redirectAddressProblem } from '#lib/server/oauth/added-apps.ts';
import { appAddresses } from '#lib/server/oauth/address.ts';
import { nameProblem } from '../making.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	maxNameLength: MAX_NAME_LENGTH,
	/** Undefined without `ORIGIN`, when no app can connect. */
	mcp: appAddresses()?.mcp
});

export const actions: Actions = {
	async addApp({ locals, request, setHeaders }) {
		if (!appAddresses()) error(503, 'Connecting apps is turned off here.');
		const db = getDb();
		const userId = locals.user!.id;
		// Read before the form, which can be slow to arrive.
		const passwordHash = passwordHashOf(db, userId);
		const form = await request.formData();
		const read = (name: string) => String(form.get(name) ?? '').trim();
		const name = read('name');
		const redirectUri = read('redirectUri');

		const problems = {
			name: nameProblem(name),
			redirectUri: redirectUri ? redirectAddressProblem(redirectUri) : undefined
		};
		if (problems.name || problems.redirectUri)
			return fail(400, { name, redirectUri, problems, made: undefined });

		// A new password removes every added app, so this mustn't add one just after.
		if (passwordHashOf(db, userId) !== passwordHash)
			error(403, 'Your password has just changed. Sign in and try again.');
		const made = addApp(db, { userId, name, redirectUri: redirectUri || null });
		// Set here, not in `load`, which doesn't run when the page's script sends the form.
		setHeaders({ 'cache-control': 'no-store' });
		return { made: { ...made, name, needsAddress: !redirectUri } };
	}
};
