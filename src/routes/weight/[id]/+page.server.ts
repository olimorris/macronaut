import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import { findWeight } from '#lib/server/weight/weights.ts';
import { correct, missing } from '../form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const { id, kg, day, time, source } = findWeight(db, userId, params.id) ?? missing();
	return { weight: { id, kg, day, time, source }, unit: weightUnit(db, userId) };
};

export const actions: Actions = {
	/** The Weight screen has its own, because a mistake has to be shown where the form is. */
	async save({ request, locals, params }) {
		const problems = correct(locals.user!.id, params.id, await request.formData());
		if (problems) return fail(400, { problems });
		redirect(303, '/weight');
	}
};
