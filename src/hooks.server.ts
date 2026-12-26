import { building, dev } from '$app/env';
import { json, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { signedInUser } from './lib/server/auth/sessions.ts';
import { printSetupCode } from './lib/server/auth/setup.ts';
import { startNightlyBackups } from './lib/server/backup/nightly.ts';
import { getDb } from './lib/server/db';
import { loadCofidFoods } from './lib/server/foods/cofid';

/** The only paths that work without signing in. Everything else is closed. */
const publicPaths = ['/setup', '/sign-in', '/invite', '/health'];

// The server waits for this before it listens. If it throws, the app exits.
export const init: ServerInit = () => {
	if (building) return;
	const db = getDb();
	loadCofidFoods(db);
	printSetupCode(db);
	// The dev server runs this again on each reload, which would start another nightly backup.
	if (!dev) startNightlyBackups(db.$client);
};

export const handle: Handle = async ({ event, resolve }) => {
	const open = isPublic(event);
	// Prerendered pages are served as files, without coming through here.
	if (building && !open) {
		throw new Error(`${event.url.pathname} needs sign-in, so it can't be prerendered`);
	}

	event.locals.user = building ? null : signedInUser(getDb(), event.cookies);
	if (open || event.locals.user) return resolve(event);

	const { pathname } = event.url;
	if (pathname === '/api' || pathname.startsWith('/api/')) {
		return json({ message: 'Sign in first' }, { status: 401 });
	}
	// SvelteKit turns this into the right kind of reply for a page, a form or a data request.
	redirect(303, '/sign-in');
};

function isPublic({ url, isRemoteRequest }: RequestEvent) {
	// A remote function's `url` is whatever path the browser says it was called from.
	return !isRemoteRequest && publicPaths.includes(url.pathname);
}
