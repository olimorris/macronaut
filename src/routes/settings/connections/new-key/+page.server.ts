import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { createKey } from '#lib/server/keys/keys.ts';
import { ADD_LOG, MANAGE_LOG, PERMISSIONS } from '#lib/server/oauth/scopes.ts';
import { formData, makeSecret, readForm } from '../making.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => ({ ...formData(event), permissions: PERMISSIONS });

export const actions: Actions = {
	async makeKey(event) {
		const { name, scope, proof } = await readForm(event.request);
		if (!PERMISSIONS.some((offered) => offered.scope === scope))
			return fail(400, { name, scope: PERMISSIONS[0].scope, problems: {} });

		const result = await makeSecret(event, { name, proof }, () =>
			createKey(getDb(), { userId: event.locals.user!.id, name, scope })
		);
		if ('problems' in result) return fail(400, { name, scope, problems: result.problems });

		const scopes = scope.split(' ');
		return {
			made: {
				...result.made,
				name,
				canAdd: scopes.includes(ADD_LOG),
				canManage: scopes.includes(MANAGE_LOG)
			}
		};
	}
};
