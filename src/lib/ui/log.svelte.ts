/** Adding to the log from a page, and undoing the last add. Only the browser calls these. */
import { deserialize } from '$app/forms';
import { goto, invalidateAll } from '$app/navigation';
import { resolve } from '$app/paths';
import { lostConnection } from '#lib/offline/connection.svelte.ts';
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
	added: { day: string; ids: string[]; text: string } | null;
	problem: string | null;
}>({ added: null, problem: null });

interface Add {
	action: 'add' | 'copy' | 'saved';
	day: string;
	meal: Meal;
	/** What was added, such as "Lentil dal". */
	what: string;
	fields?: Fields;
	/** How many entries it makes. */
	count?: number;
}

/** Returns true once it's saved, with the page's data up to date. */
export async function addToLog({ action, day, meal, what, fields = [], count = 1 }: Add) {
	notice.problem = null;
	const sent = await send(action, [['day', day], ['meal', meal], ...fields], count);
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
		day,
		ids: sent.ids,
		// A copy's `what` already names the meal.
		text:
			action === 'copy' ? `Added ${what}` : `Added ${what} to ${MEAL_LABELS[meal].toLowerCase()}`
	};
	await invalidateAll();
	return true;
}

export async function undoLastAdd() {
	const added = notice.added;
	if (!added) return;
	notice.problem = null;

	const body = new FormData();
	for (const id of added.ids) body.append('id', id);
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
