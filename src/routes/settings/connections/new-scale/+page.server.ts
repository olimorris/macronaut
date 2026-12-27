import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { createWeightCode } from '#lib/server/keys/weight-codes.ts';
import { formData, makeSecret, readForm } from '../making.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => formData(event);

export const actions: Actions = {
	async makeWeightCode(event) {
		const { name, proof } = await readForm(event.request);
		const { id, username } = event.locals.user!;

		const result = await makeSecret(event, { name, proof }, () =>
			createWeightCode(getDb(), id, name)
		);
		if ('problems' in result) return fail(400, { name, problems: result.problems });

		return { made: { ...result.made, name, username } };
	}
};
