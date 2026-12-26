import type { RequestEvent } from '@sveltejs/kit';

/** The one page that sign-in returns to. An app opens it, so losing it would lose the request. */
const APPROVAL = '/oauth/authorize';

/** The sign-in address for someone who's signed out, which remembers an app's request to connect. */
export function signInAddress({ url }: Pick<RequestEvent, 'url'>): string {
	if (url.pathname !== APPROVAL) return '/sign-in';
	return withReturn('/sign-in', url.pathname + queryWithoutAction(url));
}

/** Where to go after signing in, if the sign-in address says. Only ever the approval page here. */
export function returnAddress({ url }: Pick<RequestEvent, 'url'>): string | undefined {
	const asked = url.searchParams.get('return');
	if (!asked?.startsWith('/') || !URL.canParse(asked, url.origin)) return;
	const { origin, pathname, search } = new URL(asked, url.origin);
	if (origin === url.origin && pathname === APPROVAL) return pathname + search;
}

export const withReturn = (path: string, address: string | undefined) =>
	address ? `${path}?${new URLSearchParams({ return: address })}` : path;

/** The query as the app wrote it. A form on the page adds the name of its button, like `/allow`. */
function queryWithoutAction({ searchParams }: URL) {
	const query = new URLSearchParams(searchParams);
	for (const name of searchParams.keys()) if (name.startsWith('/')) query.delete(name);
	return `?${query}`;
}
