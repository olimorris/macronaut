/** Changing the log from a page, and undoing adds and moves. Only the browser calls these. */
import { deserialize } from '$app/forms';
import { goto, invalidateAll } from '$app/navigation';
import { resolve } from '$app/paths';
import { connection, lostConnection } from '#lib/offline/connection.svelte.ts';
import {
	entriesOf,
	isHere,
	keepEntries,
	moveWaiting,
	removeEntries,
	sendWaiting
} from '#lib/offline/send.svelte.ts';
import type { ToLog } from '#lib/offline/waiting.ts';
import { MEAL_LABELS, type Meal } from './meals.ts';
import { makeSender, type Fields, type Post } from './sender.ts';

/** Calls a page's actions. */
const postTo =
	(page: '/' | '/add'): Post =>
	async (action, body, signal = AbortSignal.timeout(10_000)) => {
		const response = await fetch(`${resolve(page)}?/${action}`, {
			method: 'POST',
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
			body,
			signal
		});
		return deserialize(await response.text());
	};

/** Calls an action on the Add food page. */
export const post = postTo('/add');
const postToToday = postTo('/');

const send = makeSender(post);

/** An entry going to another meal. */
export interface Move {
	/** Who's moving it, from the page's own data. */
	account: string;
	day: string;
	id: string;
	/** What it is, such as "Toast". */
	what: string;
	from: Meal;
	to: Meal;
	/** The IDs in the meal it's leaving, in order, so that Undo can put it back in its place. */
	order?: string[];
	/** Set for an undo: the `order` from when it was in `to`. */
	back?: string[];
	/** Its place among what's waiting on this device, if it was moved there. */
	place?: number;
}

/**
 * The moves made on this page, which show ahead of the server. One applies to a day until that day
 * is loaded again after `settledAt`, when the server answered.
 */
export const moves = $state<(Move & { settledAt?: number })[]>([]);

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
		/** Set if it was a move, which is undone by moving it back. */
		move?: Move;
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
 * Returns the new entries' IDs once they're saved, and null if they couldn't be. Saved means on
 * this device if `items` is given, and otherwise on the server, with the page's data up to date.
 */
export async function addToLog(add: Add) {
	const { action, account, day, meal, what, fields = [], count = 1 } = add;
	notice.problem = null;
	const kept = await addToDevice(add);
	if (kept) return kept;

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
		return null;
	}
	notice.added = {
		account,
		day,
		ids: sent.ids,
		// A copy's `what` already names the meal.
		text: action === 'copy' ? `Added ${what}` : addedText(what, meal)
	};
	await invalidateAll();
	return sent.ids;
}

/** Said when something can only be moved on the server, which can't be reached. */
const MOVE_OFFLINE = 'Moving this needs a connection';

/** What's still waiting on this device can move at any time. Anything else needs the server. */
export const canMove = (account: string, id: string) => !connection.offline || isHere(account, id);

export function sayCantMove() {
	notice.added = null;
	notice.problem = MOVE_OFFLINE;
}

/**
 * Moves an entry that's waiting on this device. Returns its place from before, or null if it isn't
 * here, or was sent meanwhile.
 */
async function moveHere({ account, id, to, back, place }: Move) {
	if (!isHere(account, id)) return null;
	// A plain copy, because the device can't store what Svelte wraps.
	const undo = back && place !== undefined ? { order: [...back], place } : undefined;
	return moveWaiting(id, to, undo).catch(() => null);
}

/** Moves are sent one at a time, so that the server ends up with the last one. */
let sending: Promise<unknown> = Promise.resolve();

/**
 * Shows a move at once, then saves it. Returns false, and puts the entry back, if it can't be
 * saved. `failed` starts what the notice says then.
 */
async function move(wanted: Move, failed: string) {
	moves.push({ ...wanted });
	// The one in the array, so that changing it is noticed.
	const shown = moves[moves.length - 1];

	const body = new FormData();
	body.append('account', wanted.account);
	body.append('id', wanted.id);
	body.append('meal', wanted.to);
	for (const id of wanted.back ?? []) body.append('order', id);
	const sent = sending.then(() => postToToday('move', body).catch(() => null));
	sending = sent;
	const result = await sent;

	if (result?.type === 'success') {
		shown.settledAt = Date.now();
		await invalidateAll();
		return true;
	}

	moves.splice(moves.indexOf(shown), 1);
	const why =
		result?.type === 'failure' && result.data?.message
			? String(result.data.message)
			: 'Check your connection, then try again.';
	notice.problem = `${failed} ${why}`;
	if (!result) await lostConnection();
	else if (result.type === 'redirect') {
		// Signed out. The location comes from the server, so it's already resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		await goto(result.location);
	} else await invalidateAll();
	return false;
}

/**
 * Moves an entry to the end of another meal without saying so, for a page that's about to close.
 * Returns false if it couldn't, and then the notice says why.
 */
export async function moveQuietly(wanted: Move) {
	notice.problem = null;
	if ((await moveHere(wanted)) !== null) return true;
	notice.added = null;
	return move(wanted, `Couldn't move ${wanted.what}.`);
}

/** Moves an entry to the end of another meal, and offers to move it back. */
export async function moveEntry(wanted: Move) {
	const { account, day, id, what, to } = wanted;
	const done = {
		account,
		day,
		ids: [id],
		text: `Moved ${what} to ${MEAL_LABELS[to].toLowerCase()}`,
		move: wanted
	};
	notice.problem = null;
	const place = await moveHere(wanted);
	if (place !== null) {
		notice.added = { ...done, kept: true, move: { ...wanted, place } };
		return;
	}
	if (connection.offline) return sayCantMove();
	notice.added = done;
	// Read back, because the state holds its own copy.
	const mine = notice.added;
	if (!(await move(wanted, `Couldn't move ${what}.`)) && notice.added === mine) {
		notice.added = null;
	}
}

const addedText = (what: string, meal: Meal) =>
	`Added ${what} to ${MEAL_LABELS[meal].toLowerCase()}`;

/**
 * Saves what's added on this device, then starts sending it. Returns null if it can't be: the
 * browser may not allow storage, and then it has to go straight to the server.
 */
async function addToDevice({ account, day, meal, what, items }: Add) {
	if (!account || !items) return null;
	let ids: string[];
	try {
		ids = await keepEntries({ account, day, meal }, items);
	} catch {
		return null;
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
	return ids;
}

/** Asks the server to remove entries. Null if it never answered. */
function sendUndo(ids: string[], account: string | undefined) {
	const body = new FormData();
	if (account !== undefined) body.append('account', account);
	for (const id of ids) body.append('id', id);
	return post('undo', body).catch(() => null);
}

const UNDO_FAILED = "Couldn't undo. Check your connection, then try again.";

/**
 * Removes entries added earlier, not only the last, so that nothing offers to undo them again.
 * Returns why it couldn't, or null once they're gone.
 */
export async function undoAdded(ids: string[], account: string) {
	const result = await sendUndo(ids, account);
	if (result?.type !== 'success') {
		// Signed out. The location comes from the server, so it's already resolved.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		if (result?.type === 'redirect') await goto(result.location);
		if (!result) await lostConnection();
		return result?.type === 'failure' ? String(result.data?.message) : UNDO_FAILED;
	}
	if (notice.added?.ids.some((id) => ids.includes(id))) notice.added = null;
	await invalidateAll();
	return null;
}

export async function undoLastAdd() {
	const added = notice.added;
	if (!added) return;
	notice.problem = null;

	if (added.move) {
		const { from, to, what, order } = added.move;
		notice.added = null;
		const back = { ...added.move, from: to, to: from, back: order };
		// It may have been sent since it was moved here, and then the server moves it back.
		if ((await moveHere(back)) !== null) return;
		// Undo can be tried again, unless something else has happened since.
		if (!(await move(back, `Couldn't undo moving ${what}.`)) && notice.added === null) {
			notice.added = added;
		}
		return;
	}

	const ids = added.kept ? await removeEntries(added.ids).catch(() => added.ids) : added.ids;
	if (ids.length === 0) {
		if (notice.added === added) notice.added = null;
		return;
	}

	const result = await sendUndo(ids, added.account);

	if (result?.type !== 'success') {
		notice.problem = UNDO_FAILED;
		// Undo tries this one again, even if something else was added meanwhile.
		notice.added = added;
		if (!result) await lostConnection();
		return;
	}
	if (notice.added === added) notice.added = null;
	await invalidateAll();
}

/** Marks a day complete, or not. The page's data is up to date once it's done. */
export async function markDay(account: string, day: string, complete: boolean) {
	notice.problem = null;
	const body = new FormData();
	body.append('account', account);
	body.append('day', day);
	body.append('complete', String(complete));
	const result = await postToToday('mark', body).catch(() => null);

	if (result?.type === 'success') {
		await invalidateAll();
		return;
	}
	notice.problem =
		result?.type === 'failure'
			? String(result.data?.message)
			: "Couldn't save. Check your connection, then try again.";
	// Otherwise the problem would show with an Undo for the last add.
	notice.added = null;
	if (!result) await lostConnection();
	// Signed out. The location comes from the server, so it's already resolved.
	// eslint-disable-next-line svelte/no-navigation-without-resolve
	if (result?.type === 'redirect') await goto(result.location);
}
