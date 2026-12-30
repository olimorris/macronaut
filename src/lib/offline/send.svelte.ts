/**
 * Sends the entries waiting on this device while the app is open, and tells its pages what's still
 * waiting. Only the browser calls these.
 */
import { invalidateAll } from '$app/navigation';
import { navigating, page } from '$app/state';
import type { Meal } from '#lib/ui/meals.ts';
import { askWho, connection, lostConnection } from './connection.svelte.ts';
import { ACCOUNT_HEADER, NOBODY } from './format.ts';
import { oneAtATime } from './once.ts';
import * as queue from './queue.ts';
import { daysUpdatedAt } from './store.ts';
import { isUnsent, type ToLog, type Waiting } from './waiting.ts';

class Held {
	/** Everyone's. Show them with `entriesOf`. */
	entries = $state.raw<Waiting[]>([]);
}
const held = new Held();

/** One person's entries on this device. `account` has to come with the page's own data. */
export const entriesOf = (account: string | null | undefined) =>
	held.entries.filter((entry) => entry.account === account);

let others: BroadcastChannel | undefined;

/** Reads the entries again, here and in any other tab. */
async function changed() {
	await readWaiting();
	others?.postMessage('changed');
}

export async function readWaiting() {
	held.entries = await queue.readAll();
}

/** Keeps this page up to date with changes from other tabs. Returns how to stop. */
export function watchWaiting() {
	readWaiting().catch(() => {});
	others = new BroadcastChannel('macronaut-waiting');
	others.onmessage = () => readWaiting().catch(() => {});
	return () => others?.close();
}

/** Saves entries on this device and returns their IDs. Fails if the browser can't keep them. */
export async function keepEntries(
	to: { account: string; day: string; meal: Meal },
	items: ToLog[]
) {
	const ids = await queue.keep(to, items);
	await changed();
	return ids;
}

/** Removes entries, from the server too if they may be there. Returns the IDs that aren't here. */
export async function removeEntries(ids: string[]) {
	const missing = await queue.removeEntries(ids);
	await changed();
	if (!connection.offline) void sendWaiting();
	return missing;
}

/**
 * Removes an entry that hasn't been sent, from the server too if it may be there. Returns it, to put
 * back, or null if it isn't waiting here any more.
 */
export async function takeWaiting(id: string) {
	const entry = await queue.take(id);
	await changed();
	if (!connection.offline) void sendWaiting();
	return entry;
}

/** Undoes `takeWaiting`. See `putBack` in `queue.ts`. */
export async function putBackWaiting(entry: Waiting, order?: string[]) {
	await queue.putBack(entry, order);
	await changed();
	if (!connection.offline) void sendWaiting();
}

/** Whether an entry can still be changed here, without the server. */
export const isHere = (account: string, id: string) =>
	entriesOf(account).some((entry) => entry.id === id && isUnsent(entry));

/** Moves an entry that hasn't been sent. See `move` in `queue.ts` for what it returns. */
export async function moveWaiting(id: string, meal: Meal, back?: queue.Back) {
	const place = await queue.move(id, meal, back);
	await changed();
	if (!connection.offline) void sendWaiting();
	return place;
}

export async function resizeRefused(id: string, amount: number) {
	await queue.resize(id, amount);
	await changed();
}

/** Sends a refused entry again. */
export async function retryEntry(id: string) {
	await queue.retry(id);
	await changed();
	if (!connection.offline) void sendWaiting();
}

/** How many of someone's entries would be lost if they were cleared now. */
export async function countUnsent(account: string) {
	await readWaiting();
	return queue.countUnsent(held.entries, account);
}

export async function forgetAccount(account: string) {
	await queue.forgetAccount(account);
	await changed();
}

/** Set once this page has asked for another to take its place. */
let leaving = false;

/**
 * Opens a page again, at the same address. Not reloaded: a reload could send a form a second time. A
 * query that starts with a slash is the form's.
 *
 * The next page can be made before the server has an entry that's being sent now, and arrive after
 * the answer. It would leave out one marked as sent by then, so from here on none is: an answer
 * counts as lost, and the next page sends the entry again.
 */
export function openAgain({ pathname, search }: Pick<URL, 'pathname' | 'search'>) {
	leaving = true;
	location.replace(pathname + (search.startsWith('?/') ? '' : search));
}

/** How long the server has to answer, in milliseconds. */
const WAIT = 10_000;
/** When to try again if the server is there but couldn't take an entry. */
const RETRY = 30_000;

let retry: ReturnType<typeof setTimeout> | undefined;

/** Sends what the person signed in has waiting. Safe to call at any time. */
export const sendWaiting = oneAtATime(async () => {
	clearTimeout(retry);
	await queue.forgetSettled(await daysUpdatedAt().catch(() => 0));
	await readWaiting();
	if (!held.entries.some(queue.needsSending)) return;

	const account = await askWho();
	if (account === undefined) return lostConnection();
	if (account === NOBODY) return;

	// One tab at a time, so that removing an entry can't overtake sending it.
	const signal = AbortSignal.timeout(2 * WAIT);
	const { sent, tryAgain } = await navigator.locks.request('macronaut-send', { signal }, () =>
		sendAll(account)
	);

	if (tryAgain) {
		if ((await askWho()) === undefined) await lostConnection();
		else {
			// If the app isn't in front by then, coming back to it sends them.
			retry = setTimeout(() => {
				if (document.visibilityState === 'visible') void sendWaiting();
			}, RETRY);
		}
	}
	if (sent) await reloadDay();
});

/** One that's moved or removed while it's being sent needs sending once more. */
const attempt = ({ id, state, meal }: Waiting) => `${state} ${meal} ${id}`;

async function sendAll(account: string) {
	// Nothing shows it, so it doesn't have to be reactive.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const done = new Set<string>();
	let sent = false;
	let tryAgain = false;
	for (;;) {
		// Read each time, because entries are added and removed meanwhile.
		const next = (await queue.readAll()).find(
			(entry) => entry.account === account && queue.needsSending(entry) && !done.has(attempt(entry))
		);
		const entry = next && (await queue.startSending(next.id));
		if (!next) break;
		done.add(attempt(next));
		if (!entry) continue;

		const removing = entry.state === 'removing';
		const answer = await send(entry);
		// See `openAgain`.
		if (answer === 'done' && leaving) break;
		if (answer === 'done') {
			await (removing ? queue.markRemoved(entry.id) : queue.markStored(entry.id, entry.meal));
			sent = true;
		} else if (typeof answer === 'object') {
			await queue.markRefused(entry.id, answer);
		} else if (answer === 'not now') {
			// It may be only this entry that the server fails on.
			tryAgain = true;
			continue;
		} else {
			tryAgain = answer === 'lost';
			break;
		}
		await changed();
	}
	return { sent, tryAgain };
}

/**
 * `lost` is no answer from Macronaut itself, and `not theirs` means the account has changed. Only an
 * answer that says so is a refusal. After anything else the entry goes on waiting.
 */
async function send(
	entry: Waiting
): Promise<'done' | 'lost' | 'not now' | 'not theirs' | NonNullable<Waiting['problem']>> {
	const { id, account, day, meal, food, values, order, sentTo = [] } = entry;
	const removing = entry.state === 'removing';
	const item = food
		? { kind: 'food', source: food.source, foodId: food.foodId, amount: values.amount }
		: { kind: 'typed', ...values };
	const body = removing
		? { account, id }
		: {
				...{ account, id, day, meal, item, order },
				kept: food?.kept ?? false,
				movedFrom: sentTo.filter((other) => other !== meal)
			};

	let reply: Response;
	let said: { done?: unknown; refused?: unknown; gone?: unknown } | null;
	try {
		reply = await fetch('/api/entries', {
			method: removing ? 'DELETE' : 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
			redirect: 'manual',
			signal: AbortSignal.timeout(WAIT)
		});
		said = await reply.json().catch(() => null);
	} catch {
		return 'lost';
	}
	if (!reply.headers.has(ACCOUNT_HEADER)) return 'lost';
	if (reply.ok && said?.done === true) return 'done';
	if (reply.status === 422 && typeof said?.refused === 'string') {
		return { message: said.refused, gone: said.gone === true };
	}
	return reply.status === 401 || reply.status === 409 ? 'not theirs' : 'not now';
}

/** Today may have been loaded just before the entries were stored. */
async function reloadDay() {
	await navigating.complete?.catch(() => {});
	// Other pages may have something typed in them.
	if (page.route.id === '/' && !page.error) await invalidateAll();
}
