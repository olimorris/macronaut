/** Adding to the log from a page, and undoing the last add. Only the browser calls these. */
import { deserialize } from '$app/forms';
import { goto, invalidateAll } from '$app/navigation';
import { resolve } from '$app/paths';
import { connection, lostConnection } from '#lib/offline/connection.svelte.ts';
import { entriesOf, keepEntries, removeEntries, sendWaiting } from '#lib/offline/send.svelte.ts';
import type { ToLog } from '#lib/offline/waiting.ts';
import { MEAL_LABELS, type Meal } from './meals.ts';
import { makeSender, type Fields, type Post } from './sender.ts';

/** Calls an action on the Add food page. */
export const post: Post = async (action, body, signal = AbortSignal.timeout(10_000)) => {
	const response = await fetch(`${resolve('/add')}?/${action}`, {
		method: 'POST',
		headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
		body,
		signal
	});
	return deserialize(await response.text());
};

const send = makeSender(post);

/** What just happened, for `Notice.svelte`. */
export const notice = $state<{
	added: {
		/** Whose log it went to. Nobody else is told. */
		account?: string;
		day: string;
		ids: string[];
		text: string;
		/** It was saved on this device first, so it can be undone without a connection. */
		kept?: boolean;
	} | null;
	problem: string | null;
}>({ added: null, problem: null });

interface Add {
	action: 'add' | 'copy' | 'saved';
	/** Who's adding it, from the page's own data. The server refuses it from anyone else. */
	account?: string;
	day: string;
	meal: Meal;
	/** What was added, such as "Lentil dal". */
	what: string;
	fields?: Fields;
	/** How many entries it makes. */
	count?: number;
	/** Given for what can wait on this device: often-logged foods and saved meals. */
	items?: ToLog[];
}

/** How long to stay on the page for the server to answer, for what's already on this device. */
const BRIEFLY = 1500;

/**
 * Returns true once it's saved. That's on this device if `items` is given, and otherwise on the
 * server, with the page's data up to date.
 */
export async function addToLog(add: Add) {
	const { action, account, day, meal, what, fields = [], count = 1 } = add;
	notice.problem = null;
	if (await addToDevice(add)) return true;

	const whose: Fields = account === undefined ? [] : [['account', account]];
	const sent = await send(action, [...whose, ['day', day], ['meal', meal], ...fields], count);
	if (!sent.ok) {
		notice.problem = sent.message;
		// Otherwise the problem would show with an Undo for the add before it.
		notice.added = null;
		if (sent.lost) await lostConnection();
		// Signed out. The location comes from the server, so it's already resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		if (sent.redirect) await goto(sent.redirect);
		return false;
	}
	notice.added = {
		account,
		day,
		ids: sent.ids,
		// A copy's `what` already names the meal.
		text: action === 'copy' ? `Added ${what}` : addedText(what, meal)
	};
	await invalidateAll();
	return true;
}

const addedText = (what: string, meal: Meal) =>
	`Added ${what} to ${MEAL_LABELS[meal].toLowerCase()}`;

/**
 * Saves what's added on this device, then starts sending it. Returns false if it can't be: the
 * browser may not allow storage, and then it has to go straight to the server.
 */
async function addToDevice({ account, day, meal, what, items }: Add) {
	if (!account || !items) return false;
	let ids: string[];
	try {
		ids = await keepEntries({ account, day, meal }, items);
	} catch {
		return false;
	}
	notice.added = { account, day, ids, text: addedText(what, meal), kept: true };

	if (!connection.offline) {
		await Promise.race([sendWaiting(), new Promise((done) => setTimeout(done, BRIEFLY))]);
	}
	const added = entriesOf(account).filter((entry) => ids.includes(entry.id));
	// Today shows why, so it shouldn't also say that it was added.
	if (added.some((entry) => entry.state === 'refused')) notice.added = null;
	// Asks the browser not to clear these to save space.
	if (added.some((entry) => entry.state === 'waiting')) void navigator.storage?.persist?.();
	return true;
}

export async function undoLastAdd() {
	const added = notice.added;
	if (!added) return;
	notice.problem = null;

	const ids = added.kept ? await removeEntries(added.ids).catch(() => added.ids) : added.ids;
	if (ids.length === 0) {
		if (notice.added === added) notice.added = null;
		return;
	}

	const body = new FormData();
	if (added.account !== undefined) body.append('account', added.account);
	for (const id of ids) body.append('id', id);
	const result = await post('undo', body).catch(() => null);

	if (result?.type !== 'success') {
		notice.problem = "Couldn't undo. Check your connection, then try again.";
		// Undo tries this one again, even if something else was added meanwhile.
		notice.added = added;
		if (!result) await lostConnection();
		return;
	}
	if (notice.added === added) notice.added = null;
	await invalidateAll();
}
