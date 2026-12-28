import { fail, redirect } from '@sveltejs/kit';
import { findUser } from '#lib/server/auth/accounts.ts';
import { passwordProblem } from '#lib/server/auth/passwords.ts';
import { preparePassword } from '#lib/server/auth/reset.ts';
import { sessionHash } from '#lib/server/auth/sessions.ts';
import { getDb } from '#lib/server/db/index.ts';
import { withOwnProof, type ProofProblems } from '#lib/server/two-factor/manage.ts';
import { hasTwoFactor } from '#lib/server/two-factor/store.ts';
import type { Actions, PageServerLoad } from './$types';

type Problems = ProofProblems & { newPassword?: string };

const refuse = (problems: Problems) => fail(400, { problems });

export const load: PageServerLoad = ({ locals }) => ({
	twoFactor: hasTwoFactor(getDb(), locals.user!.id)
});

export const actions: Actions = {
	async default(event) {
		const form = await event.request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		const newPassword = read('newPassword');
		const proof = { password: read('password'), code: read('code') };

		// First, so a slip in it doesn't use up a code.
		const problem = passwordProblem(newPassword);
		if (problem) return refuse({ newPassword: problem });

		// Only ever the account that's signed in, whatever else the form says.
		const db = getDb();
		const person = event.locals.user!;
		const user = findUser(db, person.username)!;
		const change = await preparePassword(db, user, newPassword, sessionHash(event.cookies));
		const result = await withOwnProof(db, event, person, proof, change);
		if ('problems' in result) return refuse(result.problems);
		redirect(303, '/settings');
	}
};
