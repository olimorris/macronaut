import { error, redirect } from '@sveltejs/kit';
import { appAddresses } from '#lib/server/oauth/address.ts';
import { answerApproval, openApproval } from '#lib/server/oauth/approval.ts';
import { PERMISSIONS, permissionsWithin } from '#lib/server/oauth/scopes.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = async ({ url, locals, setHeaders }) => {
	setHeaders({
		// Another site could put this page in a frame, and trick someone into pressing Allow.
		'Content-Security-Policy': "frame-ancestors 'none'",
		'X-Frame-Options': 'DENY',
		'Cache-Control': 'no-store'
	});

	const query = appQuery(url);
	const approval = await openApproval(addresses(), query);
	if ('redirect' in approval) redirect(303, approval.redirect, { external: true });
	if ('problem' in approval) error(400, approval.problem);

	const { appName, redirectUri, scope } = approval.request;
	return {
		appName,
		returnsTo: new URL(redirectUri).host,
		username: locals.user!.username,
		permissions: permissionsWithin(scope),
		query: query.toString()
	};
};

export const actions: Actions = {
	async allow(event) {
		// With no choice sent, it's the one that allows least.
		const picked = (await event.request.formData()).get('scope') ?? PERMISSIONS[0].scope;
		return answer(event, { allow: { scope: String(picked) } });
	},
	refuse: (event) => answer(event, 'refuse')
};

async function answer({ url, locals }: RequestEvent, choice: Parameters<typeof answerApproval>[3]) {
	const result = await answerApproval(addresses(), appQuery(url), locals.user!.id, choice);
	if ('problem' in result) error(400, result.problem);
	// The library has checked that this is one of the app's published addresses.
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
