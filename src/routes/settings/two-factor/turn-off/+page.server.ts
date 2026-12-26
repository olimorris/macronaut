import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { turnOff } from '#lib/server/two-factor/manage.ts';
import { hasTwoFactor } from '#lib/server/two-factor/store.ts';
import { readProof } from '../proof.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!hasTwoFactor(getDb(), locals.user!.id)) redirect(303, '/settings/two-factor');
};

export const actions: Actions = {
	async default(event) {
		const proof = await readProof(event.request);
		const result = await turnOff(getDb(), event, event.locals.user!, proof);
		if ('problems' in result) return fail(400, { problems: result.problems });
		redirect(303, '/settings/two-factor');
	}
};
