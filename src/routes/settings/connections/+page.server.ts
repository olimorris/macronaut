import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import {
	createKey,
	endOwnKey,
	KEY_SCOPES,
	listKeys,
	MAX_NAME_LENGTH
} from '#lib/server/keys/keys.ts';
import { appAddresses } from '#lib/server/oauth/address.ts';
import { endOwnConnection, listConnections } from '#lib/server/oauth/connections.ts';
import { scopeMeanings } from '#lib/server/oauth/scopes.ts';
import { withOwnProof } from '#lib/server/two-factor/manage.ts';
import { hasTwoFactor } from '#lib/server/two-factor/store.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const db = getDb();
	const { id } = locals.user!;
	return {
		connections: listConnections(db, id).map((connection) => ({
			id: connection.id,
			name: connection.appName,
			allows: scopeMeanings(connection.scope),
			createdAt: connection.createdAt,
			lastUsedAt: connection.lastUsedAt
		})),
		keys: listKeys(db, id).map(({ scope, ...key }) => ({ ...key, allows: scopeMeanings(scope) })),
		keyScopes: KEY_SCOPES.map((scope) => ({ scope, allows: scopeMeanings(scope) })),
		maxNameLength: MAX_NAME_LENGTH,
		twoFactor: hasTwoFactor(db, id),
		/** Undefined without `ORIGIN`. The page then uses the address it's open at. */
		origin: appAddresses()?.origin,
		/** Only for showing the setup before the page's script has run. */
		askedAt: url.origin
	};
};

export const actions: Actions = {
	async makeKey(event) {
		const form = await event.request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const name = read('name').trim();
		const scope = read('scope');

		// These go first, so a slip in them doesn't use up a code.
		if (!KEY_SCOPES.includes(scope)) return fail(400, { name, problems: {} });
		const problem = nameProblem(name);
		if (problem) return fail(400, { name, problems: { name: problem } });

		const db = getDb();
		const user = event.locals.user!;
		const proof = { password: read('password'), code: read('code') };
		const result = await withOwnProof(db, event, user, proof, () =>
			createKey(db, { userId: user.id, name, scope })
		);
		if ('problems' in result) return fail(400, { name, problems: result.problems });

		// Set here, not in `load`, which doesn't run when the page's script sends the form.
		event.setHeaders({ 'cache-control': 'no-store' });
		return { made: { ...result.done, name } };
	},

	async endConnection({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!endOwnConnection(getDb(), locals.user!.id, id)) return fail(404);
	},

	async endKey({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!endOwnKey(getDb(), locals.user!.id, id)) return fail(404);
	}
};

function nameProblem(name: string) {
	if (!name) return 'Enter a name.';
	if (name.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
	if (/\p{Cc}/u.test(name)) return 'Use only letters, numbers and symbols.';
}
