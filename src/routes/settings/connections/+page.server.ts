import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { createKey, endOwnKey, listKeys, MAX_NAME_LENGTH } from '#lib/server/keys/keys.ts';
import {
	createWeightCode,
	endOwnWeightCode,
	listWeightCodes
} from '#lib/server/keys/weight-codes.ts';
import { appAddresses } from '#lib/server/oauth/address.ts';
import { endOwnConnection, listConnections } from '#lib/server/oauth/connections.ts';
import { ADD_LOG, MANAGE_LOG, permissionLabel, PERMISSIONS } from '#lib/server/oauth/scopes.ts';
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
			permission: permissionLabel(connection.scope),
			createdAt: connection.createdAt,
			lastUsedAt: connection.lastUsedAt
		})),
		keys: listKeys(db, id).map(({ scope, ...key }) => ({
			...key,
			permission: permissionLabel(scope)
		})),
		weightCodes: listWeightCodes(db, id),
		permissions: PERMISSIONS,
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
		if (!PERMISSIONS.some((offered) => offered.scope === scope))
			return fail(400, { name, scope: PERMISSIONS[0].scope, problems: {} });
		const problem = nameProblem(name);
		if (problem) return fail(400, { name, scope, problems: { name: problem } });

		const db = getDb();
		const user = event.locals.user!;
		const proof = { password: read('password'), code: read('code') };
		const result = await withOwnProof(db, event, user, proof, () =>
			createKey(db, { userId: user.id, name, scope })
		);
		if ('problems' in result) return fail(400, { name, scope, problems: result.problems });

		// Set here, not in `load`, which doesn't run when the page's script sends the form.
		event.setHeaders({ 'cache-control': 'no-store' });
		const scopes = scope.split(' ');
		return {
			made: {
				...result.done,
				name,
				canAdd: scopes.includes(ADD_LOG),
				canManage: scopes.includes(MANAGE_LOG)
			}
		};
	},

	async makeWeightCode(event) {
		const form = await event.request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const name = read('name').trim();
		const refuse = (problems: { name?: string; password?: string; code?: string }) =>
			fail(400, { weightCode: { name, problems } });

		// This goes first, so a slip in it doesn't use up a 2FA code.
		const problem = nameProblem(name);
		if (problem) return refuse({ name: problem });

		const db = getDb();
		const user = event.locals.user!;
		const proof = { password: read('password'), code: read('code') };
		const result = await withOwnProof(db, event, user, proof, () =>
			createWeightCode(db, user.id, name)
		);
		if ('problems' in result) return refuse(result.problems);

		// Set here for the same reason as in `makeKey`.
		event.setHeaders({ 'cache-control': 'no-store' });
		return { madeWeightCode: { ...result.done, name, username: user.username } };
	},

	async endConnection({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!endOwnConnection(getDb(), locals.user!.id, id)) return fail(404);
	},

	async endKey({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!endOwnKey(getDb(), locals.user!.id, id)) return fail(404);
	},

	async endWeightCode({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!endOwnWeightCode(getDb(), locals.user!.id, id)) return fail(404);
	}
};

function nameProblem(name: string) {
	if (!name) return 'Enter a name.';
	if (name.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
	if (/\p{Cc}/u.test(name)) return 'Use only letters, numbers and symbols.';
}
