/**
 * Opens the app when the server can't be reached, and keeps the last 7 days up to date. See
 * docs/adr/0020-the-last-7-days-are-kept-on-the-device-for-one-account-at-a-time.md.
 *
 * Two things are stored: the files listed below, in a cache for this version, and the saved days,
 * through `src/lib/offline/store.ts`. No reply to a page is ever stored.
 */
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { ACCOUNT_HEADER, FORMAT, type DaysReply } from '#lib/offline/format.ts';
import { forgetDays, owner, saveDays, updateOwner, type Owner } from '#lib/offline/store.ts';
import { isFromGateway, unreachableData } from '#lib/offline/unreachable.ts';

const CACHES = 'macronaut-files-';
const CACHE = CACHES + version;

/** An empty page that starts the app. It's built without anyone signed in. */
const SHELL = '/offline';

/** The app's built files and everything in `static/`. They're the same for everyone. */
const files = new Set([...immutable, ...assets].map(({ path }) => `/${path.replace(/^\//, '')}`));

/** How long the server has to answer. */
const WAIT = 10_000;
/** After that, how long pages are told so straight away. They check for themselves meanwhile. */
const STAY_DOWN = 30_000;

/** Forms that sign someone in. Their replies name whoever was signed in before. */
const SIGN_IN = ['/sign-in', '/setup', '/invite'];

/** When the server last couldn't be reached, or 0 if it has answered since. */
let downSince = 0;

self.addEventListener('install', (event) => {
	// `reload` skips the browser's own cache. If any file is missing, this version isn't installed.
	const all = [SHELL, ...files].map((path) => new Request(path, { cache: 'reload' }));
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(all)));
});

// There's no `skipWaiting`, so this waits until no page needs the version before.
self.addEventListener('activate', (event) => event.waitUntil(takeOver()));

async function takeOver() {
	const old = (await caches.keys()).filter((name) => name.startsWith(CACHES) && name !== CACHE);
	await Promise.all(old.map((name) => caches.delete(name)));
	await self.clients.claim();
}

// Sent by a page that was opened before there was a service worker.
self.addEventListener('message', (event) => {
	if (event.data === 'update') event.waitUntil(update());
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	const get = request.method === 'GET';
	if (get && files.has(url.pathname)) event.respondWith(file(request, url));
	else if (request.mode === 'navigate') event.respondWith(visit(event, url));
	else if (get && url.pathname.endsWith('/__data.json')) event.respondWith(data(event, url));
	// SvelteKit waits for this before it shows an error, and never gives up on it.
	else if (get && url.pathname === '/_app/version.json') event.respondWith(newestVersion(request));
	else if (url.pathname === '/health' || request.headers.has('x-sveltekit-action')) {
		event.respondWith(ask(request, url).catch(() => Response.error()));
	}
});

async function file(request: Request, { pathname }: URL) {
	const cache = await caches.open(CACHE);
	return (await cache.match(pathname, { ignoreVary: true })) ?? fetch(request);
}

/** Opening a page, or sending a plain form. */
async function visit(event: FetchEvent, url: URL) {
	try {
		const reply = await ask(event.request, url);
		if (isFromGateway(reply)) return await shell();
		updateAfter(event, url, reply);
		return reply;
	} catch {
		return shell();
	}
}

async function shell() {
	const cache = await caches.open(CACHE);
	return (await cache.match(SHELL, { ignoreVary: true })) ?? Response.error();
}

/** The data for a page that's opened from another one. */
async function data(event: FetchEvent, url: URL) {
	if (isDown()) return unreachableData();
	try {
		const reply = await ask(event.request, url);
		if (isFromGateway(reply)) return unreachableData();
		updateAfter(event, url, reply);
		return reply;
	} catch {
		return unreachableData();
	}
}

async function newestVersion(request: Request) {
	if (isDown()) return Response.error();
	return answer(request).catch(() => Response.error());
}

const isDown = () => Date.now() - downSince < STAY_DOWN;

/**
 * Sends a request on to the server, unchanged, and takes in what the reply says about who's signed
 * in before the page gets it. Don't send a copy of the request: a form from another site would then
 * look like one of ours.
 */
async function ask(request: Request, url: URL): Promise<Response> {
	const before = await owner().catch(() => null);
	// A form may have been saved even if the reply is slow, so there's no limit on those here.
	const sent = request.method === 'GET' ? answer(request) : fetch(request);
	let reply: Response;
	try {
		reply = await sent;
	} catch (error) {
		if (request.method === 'GET') downSince = Date.now();
		throw error;
	}
	if (isFromGateway(reply)) {
		if (request.method === 'GET') downSince = Date.now();
		return reply;
	}
	downSince = 0;
	// With storage blocked there's nothing to remove, and the page still has to open.
	if (before) await takeIn(request, url, reply, before).catch(() => {});
	return reply;
}

async function takeIn(request: Request, url: URL, reply: Response, before: Owner) {
	const account = reply.headers.get(ACCOUNT_HEADER);
	const signsIn = request.method === 'POST' && SIGN_IN.includes(url.pathname);
	// A browser hides where a page redirects to. Signing out does, and so does having been signed
	// out. If it was neither, Today saves the days again.
	if (reply.type === 'opaqueredirect' || signsIn) await forgetDays();
	else if (account) await updateOwner(account, before);
	else if (await sendsToSignIn(reply)) await forgetDays();
}

/** SvelteKit's own form of a redirect, for a page's data or a form sent by script. */
async function sendsToSignIn(reply: Response) {
	if (!reply.headers.get('content-type')?.includes('application/json')) return false;
	const body = await reply
		.clone()
		.json()
		.catch(() => null);
	return body?.type === 'redirect' && String(body.location).startsWith('/sign-in');
}

/** Rejects if there's no answer in time. */
function answer(request: Request) {
	return new Promise<Response>((done, failed) => {
		const timer = setTimeout(() => failed(new Error('No answer')), WAIT);
		fetch(request)
			.then(done, failed)
			.finally(() => clearTimeout(timer));
	});
}

/** Today has the newest data after each change, so that's when the saved days are replaced. */
function updateAfter(event: FetchEvent, url: URL, reply: Response) {
	const isToday = url.pathname === '/' || url.pathname === '/__data.json';
	if (isToday && reply.ok && event.request.method === 'GET') event.waitUntil(update());
}

let updating: Promise<void> | undefined;
let updateAgain = false;

/** Fetches and saves the days. If that's already happening, it's done once more afterwards. */
function update(): Promise<void> {
	updateAgain = updating !== undefined;
	updating ??= (async () => {
		do {
			updateAgain = false;
			// The days saved last time are still good.
			await fetchDays().catch(() => {});
		} while (updateAgain);
		updating = undefined;
	})();
	return updating;
}

async function fetchDays() {
	const before = await owner();
	const updatedAt = Date.now();
	const reply = await fetch('/api/days', { cache: 'no-store', signal: AbortSignal.timeout(WAIT) });
	const account = reply.headers.get(ACCOUNT_HEADER);
	if (!account) return;
	const current = await updateOwner(account, before);
	if (!current || !reply.ok) return;
	const { format, days } = (await reply.json()) as DaysReply;
	// A newer server's days are left for the newer service worker.
	if (format === FORMAT) await saveDays(current, { format, days, updatedAt });
}
