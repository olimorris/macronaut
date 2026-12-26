import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { currentSetup, startSetup, turnOn } from '#lib/server/two-factor/manage.ts';
import { hasTwoFactor, recoveryCodesLeft } from '#lib/server/two-factor/store.ts';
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
	start({ locals }) {
		startSetup(getDb(), locals.user!.id);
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
