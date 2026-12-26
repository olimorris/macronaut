import type { RequestEvent } from '@sveltejs/kit';

/**
 * Apps' servers call these with a form and no `Origin` header. It's safe to let them: they take a
 * code or token in the form and never look at cookies, so another site's page gains nothing.
 */
const calledByServers = ['/oauth/token', '/oauth/revoke'];

/** What a page on another site can send without the browser asking first. */
const formTypes = [
	'application/x-www-form-urlencoded',
	'multipart/form-data',
	'text/plain',
	'text/ping',
	'application/x-sveltekit-formdata'
];

/**
 * Whether to refuse a request as a form sent from another site. This is SvelteKit's own check, which
 * is off in `vite.config.ts` because it can't make an exception for an address (ADR 0014).
 */
export function isCrossSiteForm({
	request,
	url,
	isRemoteRequest
}: Pick<RequestEvent, 'request' | 'url' | 'isRemoteRequest'>): boolean {
	if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) return false;
	const type = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
	if (type && !formTypes.includes(type)) return false;
	// A remote function's `url` is whatever path the browser says it was called from.
	if (!isRemoteRequest && calledByServers.includes(url.pathname)) return false;
	return request.headers.get('origin') !== url.origin;
}
