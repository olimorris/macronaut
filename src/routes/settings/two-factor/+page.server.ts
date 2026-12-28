import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { currentSetup, startSetup, turnOn, withOwnProof } from '#lib/server/two-factor/manage.ts';
import { hasTwoFactor, recoveryCodesLeft } from '#lib/server/two-factor/store.ts';
import { readProof } from './proof.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, setHeaders }) => {
	// The page can hold the key, so the browser mustn't keep a copy.
	setHeaders({ 'cache-control': 'no-store' });

	const db = getDb();
	const user = locals.user!;
	return {
		on: hasTwoFactor(db, user.id),
		codesLeft: recoveryCodesLeft(db, user.id),
		setup: currentSetup(db, user)
	};
};

export const actions: Actions = {
	async start(event) {
		const db = getDb();
		const user = event.locals.user!;
		// The form is from before it was turned on. Checking it would count its missing code as wrong.
		if (hasTwoFactor(db, user.id)) redirect(303, '/settings/two-factor');

		const proof = await readProof(event.request);
		const result = await withOwnProof(db, event, user, proof, () => startSetup(db, user.id));
		if ('problems' in result) return fail(400, { problems: result.problems });
		redirect(303, '/settings/two-factor');
	},

	async turnOn(event) {
		const form = await event.request.formData();
		const code = String(form.get('code') ?? '');
		const result = turnOn(getDb(), event, event.locals.user!.id, code);
		// It's already on, or was started too long ago. The page shows which.
		if ('notStarted' in result) redirect(303, '/settings/two-factor');
		if ('problem' in result) return fail(400, { problem: result.problem });
		return { recoveryCodes: result.recoveryCodes };
	}
};
