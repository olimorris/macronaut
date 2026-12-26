import { redirect } from '@sveltejs/kit';
import { endAllSessions, endSession } from '#lib/server/auth/sessions.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

// `locals.user` is set on every page that isn't public. See `src/hooks.server.ts`.

export const load: PageServerLoad = ({ locals }) => ({
	username: locals.user!.username,
	isAdmin: locals.user!.role === 'admin'
});

export const actions: Actions = {
	signOut({ cookies }) {
		endSession(getDb(), cookies);
		redirect(303, '/sign-in');
	},
	signOutEverywhere({ cookies, locals }) {
		endAllSessions(getDb(), locals.user!.id);
		endSession(getDb(), cookies);
		redirect(303, '/sign-in');
	}
};
