import { building, dev } from '$app/env';
import { json, redirect, text, type RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { isCrossSiteForm } from './lib/server/auth/cross-site.ts';
import { ACCOUNT_HEADER, NOBODY } from './lib/offline/format.ts';
import { signInAddress } from './lib/server/auth/return-to.ts';
import { signedInUser } from './lib/server/auth/sessions.ts';
import { printSetupCode } from './lib/server/auth/setup.ts';
import { startNightlyBackups } from './lib/server/backup/nightly.ts';
import { getDb } from './lib/server/db';
import { loadCofidFoods } from './lib/server/foods/cofid';
import { loadUsdaFoods } from './lib/server/foods/usda';
import { reportIfAppsAreOff } from './lib/server/oauth/address.ts';

/** The only paths that work without signing in. Everything else is closed. */
const publicPaths = [
	'/setup',
	'/sign-in',
	'/invite',
	'/health',
	// Apps call these, without a session. `/mcp` asks for an access token instead.
	'/mcp',
	'/.well-known/oauth-protected-resource',
	'/.well-known/oauth-protected-resource/mcp',
	'/.well-known/oauth-authorization-server',
	'/oauth/token',
	'/oauth/revoke',
	// Takes weights from a scale. It asks for a weight code instead.
	'/api/weight',
	// An empty page that starts the app without a connection. It's built with nobody signed in.
	'/offline'
];

// The server waits for this before it listens. If it throws, the app exits.
export const init: ServerInit = () => {
	if (building) return;
	const db = getDb();
	loadCofidFoods(db);
	loadUsdaFoods(db);
	printSetupCode(db);
	reportIfAppsAreOff();
	// The dev server runs this again on each reload, which would start another nightly backup.
	if (!dev) startNightlyBackups(db.$client);
};

export const handle: Handle = async ({ event, resolve }) => {
	if (isCrossSiteForm(event)) {
		const message = `Cross-site ${event.request.method} form submissions are forbidden`;
		return text(message, { status: 403 });
	}

	const open = isPublic(event);
	// Prerendered pages are served as files, without coming through here.
	if (building && !open) {
		throw new Error(`${event.url.pathname} needs sign-in, so it can't be prerendered`);
	}

	event.locals.user = building ? null : signedInUser(getDb(), event.cookies);
	if (open || event.locals.user) return forAccount(event, await resolve(event));

	const { pathname } = event.url;
	if (pathname === '/api' || pathname.startsWith('/api/')) {
		return forAccount(event, json({ message: 'Sign in first' }, { status: 401 }));
	}
	// SvelteKit turns this into the right kind of reply for a page, a form or a data request.
	redirect(303, signInAddress(event));
};

/**
 * Says whose reply it is, so that the service worker can remove anyone else's saved days. Browsers
 * don't keep what's shown to someone who's signed in, or it would outlast signing out.
 */
function forAccount({ locals }: RequestEvent, response: Response) {
	if (building) return response;
	response.headers.set(ACCOUNT_HEADER, String(locals.user?.id ?? NOBODY));
	if (locals.user && !response.headers.has('cache-control')) {
		response.headers.set('cache-control', 'private, no-store');
	}
	return response;
}

function isPublic({ url, isRemoteRequest }: RequestEvent) {
	// A remote function's `url` is whatever path the browser says it was called from.
	return !isRemoteRequest && publicPaths.includes(url.pathname);
}
