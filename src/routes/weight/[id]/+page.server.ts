import { error, fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import { findWeight, removeWeight, updateWeight } from '#lib/server/weight/weights.ts';
import { readWeight } from '../form.ts';
import type { Actions, PageServerLoad } from './$types';

/** Someone else's weight is as good as missing. */
const missing = () => error(404, "That weight doesn't exist.");

export const load: PageServerLoad = ({ locals, params }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const { id, kg, day, time } = findWeight(db, userId, params.id) ?? missing();
	return { weight: { id, kg, day, time }, unit: weightUnit(db, userId) };
};

export const actions: Actions = {
	async save({ request, locals, params }) {
		const { problems, weight } = readWeight(await request.formData());
		if (Object.keys(problems).length > 0) return fail(400, { problems });
		if (!updateWeight(getDb(), locals.user!.id, params.id, weight)) missing();
		redirect(303, '/weight');
	},

	remove({ locals, params }) {
		if (!removeWeight(getDb(), locals.user!.id, params.id)) missing();
		redirect(303, '/weight');
	}
};
