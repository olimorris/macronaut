import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { endOwnKey, listKeys } from '#lib/server/keys/keys.ts';
import { endOwnWeightCode, listWeightCodes } from '#lib/server/keys/weight-codes.ts';
import { listAddedApps, removeOwnAddedApp } from '#lib/server/oauth/added-apps.ts';
import { endOwnConnection, listConnections } from '#lib/server/oauth/connections.ts';
import { ADD_LOG, MANAGE_LOG, permissionLabel } from '#lib/server/oauth/scopes.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const db = getDb();
	const { id } = locals.user!;
	const live = listConnections(db, id);
	return {
		connections: live.map((connection) => ({
			id: connection.id,
			name: connection.appName,
			can: permissionLabel(connection.scope),
			loses: losing(connection.scope),
			createdAt: connection.createdAt,
			lastUsedAt: connection.lastUsedAt
		})),
		// Without the hashes of their secrets.
		addedApps: listAddedApps(db, id).map((app) => ({
			id: app.id,
			name: app.name,
			createdAt: app.createdAt,
			needsAddress: !app.redirectUri,
			connected: live.some(({ appId }) => appId === app.id)
		})),
		keys: listKeys(db, id).map(({ scope, ...key }) => ({
			...key,
			can: permissionLabel(scope),
			loses: losing(scope)
		})),
		scales: listWeightCodes(db, id).map((code) => ({
			...code,
			can: 'Can only add weights',
			loses: 'add weights'
		})),
		/** What "10 minutes ago" is counted from, as the device's clock may be wrong. */
		now: new Date()
	};
};

/** What something with these scopes can't do once it's ended, after "It won't be able to". */
function losing(scope: string) {
	const scopes = scope.split(' ');
	if (scopes.includes(MANAGE_LOG))
		return 'read or change your log, goals, meals, recipes and foods, or read your weight';
	if (scopes.includes(ADD_LOG)) return 'read or change your log, or read your goals and weight';
	return 'read your log, goals, saved meals or weight';
}

export const actions: Actions = {
	async endConnection({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!endOwnConnection(getDb(), locals.user!.id, id)) return fail(404);
	},

	async removeApp({ locals, request }) {
		const id = String((await request.formData()).get('id'));
		if (!removeOwnAddedApp(getDb(), locals.user!.id, id)) return fail(404);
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
