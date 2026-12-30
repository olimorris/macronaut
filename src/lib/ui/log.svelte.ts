/** Changing the log from a page, and undoing adds, moves and deletes. Only the browser calls these. */
import { deserialize } from '$app/forms';
import { goto, invalidateAll } from '$app/navigation';
import { resolve } from '$app/paths';
import { connection, lostConnection } from '#lib/offline/connection.svelte.ts';
import {
	entriesOf,
	isHere,
	keepEntries,
	moveWaiting,
	putBackWaiting,
	removeEntries,
	sendWaiting,
	takeWaiting
} from '#lib/offline/send.svelte.ts';
import type { ToLog, Waiting } from '#lib/offline/waiting.ts';
import type { FoodResult } from '#lib/server/foods/search.ts';
import { orderAround } from './day-order.ts';
import { MEAL_LABELS, type Meal } from './meals.ts';
import { makeSender, type Fields, type Post } from './sender.ts';

/** Calls a page's actions. */
const postTo =
	(page: () => string): Post =>
	async (action, body, signal = AbortSignal.timeout(10_000)) => {
		const response = await fetch(`${page()}?/${action}`, {
			method: 'POST',
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
			body,
			signal
		});
		return deserialize(await response.text());
	};

/** Calls an action on the Add food page. */
export const post = postTo(() => resolve('/add'));
const postToToday = postTo(() => resolve('/'));
const postToMeal = (id: number) => postTo(() => resolve('/meals/[id]', { id: `${id}` }));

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

/** An amount of a food that goes straight to the server, such as a recipe. */
export interface Eaten {
	food: Pick<FoodResult, 'source' | 'id' | 'per'>;
	amount: number;
	/** What was last logged of it until then, if anything was. */
	before?: number;
}

/**
 * The amounts this page has sent straight to the server, which count ahead of it. One applies to
 * lists that were loaded before `settledAt`, when the server last answered about it. Not `$state`,
 * as it's only read when something is pressed.
 */
const sentAmounts: (Eaten & {
	account?: string;
	ids: string[];
	settledAt: number;
	undone?: boolean;
})[] = [];

/** What was last logged of a food, given what lists loaded at `loadedAt` say it was. */
export function lastSent(
	account: string,
	food: Eaten['food'],
	loadedAt: number,
	loaded: number | undefined
) {
	const sent = sentAmounts.findLast(
		(one) =>
			one.account === account &&
			one.food.source === food.source &&
			one.food.id === food.id &&
			one.food.per === food.per &&
			one.settledAt > loadedAt
	);
	if (!sent) return loaded;
	return sent.undone ? sent.before : sent.amount;
}

/** Stops counting what the server has removed. */
function unsend(ids: string[]) {
	for (const one of sentAmounts) {
		if (!one.ids.some((id) => ids.includes(id))) continue;
		one.undone = true;
		one.settledAt = Date.now();
	}
}

/** What just happened, for `Notice.svelte`. */
export const notice = $state<{
	added: {
		/** Whose log it went to. Nobody else is told. */
		account?: string;
		/** The day it happened on. A saved meal isn't on one. */
		day?: string;
		/** The entries it was about. */
		ids: string[];
		text: string;
		/** Set if a saved meal was deleted, which shows where they're listed. */
		savedMeal?: boolean;
		/** It was saved on this device first, so it can be undone without a connection. */
		kept?: boolean;
		/** Set if it was a move, which is undone by moving it back. */
		move?: Move;
		/** Set if it was a delete. Puts back what was deleted, and says so if it can't. */
		putBack?: () => Promise<void>;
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
	/** Given for a food, so that it's known as the last amount before the page has loaded again. */
	eaten?: Eaten;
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
	if (add.eaten) {
		sentAmounts.push({ ...add.eaten, account, ids: sent.ids, settledAt: Date.now() });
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

/** Said when something can only be deleted on the server, which can't be reached. */
const DELETE_OFFLINE = 'Deleting this needs a connection';
const TRY_AGAIN = 'Check your connection, then try again.';

/** An entry to delete. */
export interface Deletion {
	/** Who's deleting it, from the page's own data. */
	account: string;
	day: string;
	id: string;
	/** What it is, such as "Toast". */
	what: string;
}

/**
 * What this page has deleted from the server, which days leave out ahead of it. One applies to a day
 * until that day is loaded again after `settledAt`, when the server answered.
 */
export const deletions = $state<{ id: string; settledAt?: number }[]>([]);

/** Why the server didn't do as it was asked, as a sentence. */
const reason = (result: Awaited<ReturnType<Post>> | null) =>
	result?.type === 'failure' && result.data?.message ? String(result.data.message) : TRY_AGAIN;

/** After something the server didn't do: says so if it can't be reached, or goes to sign in. */
async function notDone(result: Awaited<ReturnType<Post>> | null) {
	if (!result) await lostConnection();
	// Signed out. The location comes from the server, so it's already resolved.
	// eslint-disable-next-line svelte/no-navigation-without-resolve
	else if (result.type === 'redirect') await goto(result.location);
}

/**
 * Deletes an entry without asking, and offers to put it back. Today leaves it out at once. If it
 * can't be deleted it shows again, and the notice says why. A food's own screen gives `leave`, which
 * is called once the food is gone, in place of loading that screen again.
 */
export async function deleteEntry(
	{ account, day, id, what }: Deletion,
	leave?: () => Promise<unknown>
) {
	const order = orderAround(id);
	const done = { account, day, ids: [id], text: `Deleted ${what}` };
	const cant = (problem: string) => {
		notice.added = null;
		notice.problem = problem;
	};
	notice.problem = null;

	if (isHere(account, id)) {
		let taken: Waiting | null;
		try {
			taken = await takeWaiting(id);
		} catch {
			return cant(`Couldn't delete ${what}. This device couldn't save the change.`);
		}
		// Otherwise it was sent meanwhile, and only the server can delete it.
		if (taken) {
			const entry = taken;
			notice.added = { ...done, kept: true, putBack: () => putBackHere(entry, order) };
			await leave?.();
			return;
		}
	}
	if (connection.offline) return cant(DELETE_OFFLINE);

	deletions.push({ id });
	// The one in the array, so that changing it is noticed.
	const shown = deletions[deletions.length - 1];
	const showAgain = () => {
		const at = deletions.indexOf(shown);
		if (at >= 0) deletions.splice(at, 1);
	};

	const body = new FormData();
	body.append('account', account);
	body.append('id', id);
	// After any move of it that's still on its way.
	const answer = sending.then(() => postToToday('remove', body).catch(() => null));
	sending = answer;

	notice.added = {
		...done,
		async putBack() {
			const result = await answer;
			// If it couldn't be deleted, there's nothing to put back.
			if (result?.type !== 'success' || !result.data?.undo) return;
			const body = new FormData();
			body.append('account', account);
			body.append('undo', String(result.data.undo));
			await restore(postToToday, body, showAgain);
		}
	};
	// Read back, because the state holds its own copy.
	const mine = notice.added;

	const result = await answer;
	if (result?.type === 'success') {
		shown.settledAt = Date.now();
		// Another device got there first, so there's nothing to put back.
		if (!result.data?.undo && notice.added === mine) cant(`${what} was already deleted`);
		await (leave ?? invalidateAll)();
		return;
	}
	showAgain();
	const problem = `Couldn't delete ${what}. ${reason(result)}`;
	if (notice.added === mine) cant(problem);
	else notice.problem = problem;
	await notDone(result);
}

/**
 * Deletes a saved meal without asking, and offers to put it back. `leave` is called once it's gone.
 * If it can't be deleted, the notice says why and the page stays.
 */
export async function deleteSavedMeal(
	{ id, name }: { id: number; name: string },
	leave: () => Promise<unknown>
) {
	const send = postToMeal(id);
	notice.problem = null;
	const result = await send('remove', new FormData()).catch(() => null);

	if (result?.type !== 'success') {
		notice.added = null;
		notice.problem = `Couldn't delete ${name}. ${reason(result)}`;
		await notDone(result);
		return;
	}
	const undo = result.data?.undo;
	if (undo) {
		const body = new FormData();
		body.append('undo', String(undo));
		notice.added = {
			ids: [],
			text: `Deleted ${name}`,
			savedMeal: true,
			putBack: () => restore(send, body)
		};
	} else {
		// Another device got there first, so there's nothing to put back.
		notice.added = null;
		notice.problem = `${name} was already deleted`;
	}
	await leave();
}

/** Puts back an entry that was waiting on this device, whether or not there's a connection. */
async function putBackHere(entry: Waiting, order?: string[]) {
	const added = notice.added;
	try {
		await putBackWaiting(entry, order);
	} catch {
		notice.problem = "Couldn't undo. This device couldn't save the change.";
		return;
	}
	if (notice.added === added) notice.added = null;
}

/** Asks the server to put back what it deleted. */
async function restore(send: Post, body: FormData, showAgain?: () => void) {
	const added = notice.added;
	// From an earlier try.
	notice.problem = null;
	const result = await send('restore', body).catch(() => null);

	if (result?.type === 'success') {
		showAgain?.();
		if (notice.added === added) notice.added = null;
		await invalidateAll();
		return;
	}
	if (result?.type === 'failure') {
		// Trying again wouldn't help.
		if (notice.added === added) notice.added = null;
		notice.problem = reason(result);
		return;
	}
	notice.problem = UNDO_FAILED;
	await notDone(result);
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
 * `problem` is why it couldn't, or null if they've been signed out: they're at sign-in by then.
 */
async function removeAdded(ids: string[], account: string | undefined) {
	const result = await sendUndo(ids, account);
	if (result?.type === 'success') {
		unsend(ids);
		if (notice.added?.ids.some((id) => ids.includes(id))) notice.added = null;
		await invalidateAll();
		return { removed: true as const };
	}
	await notDone(result);
	if (result?.type === 'redirect') return { removed: false as const, problem: null };
	const problem = result?.type === 'failure' ? String(result.data?.message) : UNDO_FAILED;
	return { removed: false as const, problem };
}

/** Removes entries added earlier. Returns why it couldn't, or null once they're gone. */
export async function undoAdded(ids: string[], account: string | undefined) {
	const result = await removeAdded(ids, account);
	return result.removed ? null : (result.problem ?? UNDO_FAILED);
}

export async function undoLastAdd() {
	const added = notice.added;
	if (!added) return;
	notice.problem = null;

	if (added.putBack) return added.putBack();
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

	const result = await removeAdded(ids, added.account);
	if (!result.removed) {
		notice.problem = result.problem;
		// Undo tries this one again, even if something else was added meanwhile.
		notice.added = added;
	}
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
