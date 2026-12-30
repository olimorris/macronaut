import { error, fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { appAddresses } from '#lib/server/oauth/address.ts';
import { answerApproval, openApproval } from '#lib/server/oauth/approval.ts';
import { isGemini } from '#lib/server/oauth/gemini.ts';
import { PERMISSIONS, permissionsWithin } from '#lib/server/oauth/scopes.ts';
import { hasTwoFactor } from '#lib/server/two-factor/store.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = async ({ url, locals, setHeaders }) => {
	setHeaders({
		// Another site could put this page in a frame, and trick someone into pressing Allow.
		'Content-Security-Policy': "frame-ancestors 'none'",
		'X-Frame-Options': 'DENY',
		'Cache-Control': 'no-store'
	});

	const query = appQuery(url);
	const approval = await openApproval(addresses(), query, locals.user!.id);
	if ('redirect' in approval) redirect(303, approval.redirect, { external: true });
	if ('problem' in approval) error(400, approval.problem);

	const { appId, appName, redirectUri, scope } = approval.request;
	return {
		appName,
		isGemini: isGemini(appId),
		returnsTo: new URL(redirectUri).host,
		username: locals.user!.username,
		permissions: permissionsWithin(scope),
		twoFactor: hasTwoFactor(getDb(), locals.user!.id),
		query: query.toString()
	};
};

export const actions: Actions = {
	async allow(event) {
		const form = await event.request.formData();
		const read = (name: string) => String(form.get(name) ?? '');
		// With no choice sent, it's the one that allows least.
		const scope = String(form.get('scope') ?? PERMISSIONS[0].scope);
		const proof = { password: read('password'), code: read('code') };

		const result = await answer(event, { allow: { scope, proof, visitor: event } });
		// The page is shown again, with the permission still picked.
		return fail(400, { scope, problems: result.problems });
	},
	refuse: async (event) => {
		await answer(event, 'refuse');
	}
};

/** Sends the person on, unless their password or code was wrong. */
async function answer({ url, locals }: RequestEvent, choice: Parameters<typeof answerApproval>[3]) {
	const result = await answerApproval(addresses(), appQuery(url), locals.user!, choice);
	if ('problems' in result) return result;
	if ('problem' in result) error(400, result.problem);
	// The library has checked that this is one of the app's own addresses.
	redirect(303, result.redirect, { external: true });
}

function addresses() {
	return (
		appAddresses() ??
		error(503, 'Connecting apps is turned off here. Whoever runs Macronaut can turn it on.')
	);
}

/** What the app put in the address, without the name of the button that was pressed. */
function appQuery({ searchParams }: URL) {
	return new URLSearchParams([...searchParams].filter(([name]) => !name.startsWith('/')));
}
