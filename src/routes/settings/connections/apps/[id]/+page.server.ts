/** One of the person's added apps: what to give it, and the redirect address it gave. */
import { error, fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import {
	findOwnAddedApp,
	redirectAddressProblem,
	setRedirectAddress
} from '#lib/server/oauth/added-apps.ts';
import { appAddresses } from '#lib/server/oauth/address.ts';
import type { Actions, PageServerLoad } from './$types';

const NOT_FOUND = "You haven't added that app.";

export const load: PageServerLoad = ({ locals, params }) => {
	const app = findOwnAddedApp(getDb(), locals.user!.id, params.id) ?? error(404, NOT_FOUND);
	const { id, name, redirectUri } = app;
	return { app: { id, name, redirectUri }, mcp: appAddresses()?.mcp };
};

export const actions: Actions = {
	async saveAddress({ locals, params, request }) {
		const redirectUri = String((await request.formData()).get('redirectUri') ?? '').trim();
		const problem = redirectUri
			? redirectAddressProblem(redirectUri)
			: 'Enter the redirect address.';
		if (problem) return fail(400, { redirectUri, problem });

		if (!setRedirectAddress(getDb(), locals.user!.id, params.id, redirectUri))
			error(404, NOT_FOUND);
		return { saved: true };
	}
};
