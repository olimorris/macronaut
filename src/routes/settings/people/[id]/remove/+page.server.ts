import { error, redirect } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth/admin.ts';
import { findPerson, removePerson } from '#lib/server/auth/people.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

const refuseSelf = () => error(403, "You can't remove your own account");

export const load: PageServerLoad = ({ locals, params }) => {
	const admin = requireAdmin(locals);
	const person = findPerson(getDb(), Number(params.id));
	if (!person) error(404, 'That account no longer exists');
	if (person.id === admin.id) refuseSelf();
	return { username: person.username };
};

export const actions: Actions = {
	default({ locals, params }) {
		const admin = requireAdmin(locals);
		if (removePerson(getDb(), admin.id, Number(params.id)) === 'self') refuseSelf();
		// If someone else's click already removed them, that's what was asked for.
		redirect(303, '/settings/people');
	}
};
