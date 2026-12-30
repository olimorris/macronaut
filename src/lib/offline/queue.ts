/**
 * The only code that keeps entries waiting to be sent. They're in a database of their own, because
 * nothing else has them: the saved days in `store.ts` can be thrown away, and these can't. See
 * docs/adr/0023-added-food-waits-on-the-device-until-the-account-that-logged-it-can-send-it.md.
 *
 * `send.svelte.ts` calls these, and tells the open pages about each change.
 */
import type { Meal } from '#lib/ui/meals.ts';
import { database, result } from './database.ts';
import { isUnsent, mealsSentTo, valuesFor, type ToLog, type Waiting } from './waiting.ts';

const transact = database('macronaut-waiting', 'entries', { keyPath: 'id' });

const all = async (store: IDBObjectStore): Promise<Waiting[]> => await result(store.getAll());
const find = async (store: IDBObjectStore, id: string): Promise<Waiting | undefined> =>
	await result(store.get(id));

/** Everyone's, in the order they were added. */
export const readAll = async () =>
	(await transact('readonly', all)).sort((a, b) => a.place - b.place);

/** Saves new entries, and returns their IDs. */
export const keep = (to: { account: string; day: string; meal: Meal }, items: ToLog[]) =>
	transact('readwrite', async (store) => {
		const now = Date.now();
		return items.map(({ food, values }, index) => {
			const id: string = crypto.randomUUID();
			const place = now + index / 1000;
			store.add({ ...to, id, food, values, place, state: 'waiting' } satisfies Waiting);
			return id;
		});
	});

/** Call this just before sending an entry. Undefined if it has since been removed or sent. */
export const startSending = (id: string) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (entry?.state === 'removing') return entry;
		if (entry?.state !== 'waiting') return;
		const tried: Waiting = {
			...entry,
			triedAt: entry.triedAt ?? Date.now(),
			sentTo: [...new Set([...mealsSentTo(entry), entry.meal])]
		};
		store.put(tried);
		return tried;
	});

/**
 * The server has stored it in `meal`. If it was removed meanwhile, the server's copy still has to go.
 * If it was moved, it goes on waiting, to be sent again under its new meal.
 */
export const markStored = (id: string, meal: Meal) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (entry?.state === 'waiting' && entry.meal === meal) {
			store.put({ ...entry, state: 'sent', settledAt: Date.now() } satisfies Waiting);
		}
	});

export const markRefused = (id: string, problem: Waiting['problem']) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (entry?.state === 'removing') store.delete(id);
		else if (entry?.state === 'waiting') {
			// So the server doesn't have it, under any meal.
			const untried = { triedAt: undefined, sentTo: undefined };
			store.put({ ...entry, ...untried, state: 'refused', problem } satisfies Waiting);
		}
	});

/** The server's copy is gone. If it was put back meanwhile, it goes on waiting, to be sent again. */
export const markRemoved = (id: string) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (entry?.state === 'removing')
			store.put({ ...entry, state: 'removed', settledAt: Date.now() } satisfies Waiting);
	});

/**
 * Removes entries. Any the server may have are hidden, and kept until its copy is removed too.
 * Returns the IDs that aren't on this device.
 */
export const removeEntries = (ids: string[]) =>
	transact('readwrite', async (store) => {
		const missing: string[] = [];
		for (const id of ids) {
			const entry = await find(store, id);
			if (!entry) missing.push(id);
			else if (entry.triedAt) store.put({ ...entry, state: 'removing' } satisfies Waiting);
			else store.delete(id);
		}
		return missing;
	});

/**
 * Removes one entry that hasn't been sent, in the same way, and returns it as it was, for `putBack`.
 * Null if it isn't waiting here any more, and then only the server can remove it.
 */
export const take = (id: string) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (!entry || !isUnsent(entry)) return null;
		if (entry.triedAt) store.put({ ...entry, state: 'removing' } satisfies Waiting);
		else store.delete(id);
		return entry;
	});

/**
 * Puts back an entry that `take` returned, still waiting or still refused. `order` is the IDs in its
 * meal, in order, from when it was there. One that's back already is left as it is.
 */
export const putBack = (entry: Waiting, order = entry.order) =>
	transact('readwrite', async (store) => {
		const now = await find(store, entry.id);
		if (now && now.state !== 'removing' && now.state !== 'removed') return;
		// Unless it's still being removed, the server doesn't have it, under any meal.
		const tried = now?.state === 'removing' ? {} : { triedAt: undefined, sentTo: undefined };
		store.put({ ...entry, ...tried, order } satisfies Waiting);
	});

/** Where to put an entry back, to undo a move. */
export interface Back {
	/** Its place among what's waiting, as `move` returned it. */
	place: number;
	/** The IDs in the meal it goes back to, in order, from when it was there. */
	order: string[];
}

/**
 * Moves an entry that hasn't been sent to the end of another meal, or `back` to where it was. Returns
 * its place from before, or null if it isn't waiting here any more, and then only the server can move
 * it. One that was refused stays refused.
 */
export const move = (id: string, meal: Meal, back?: Back) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (!entry || !isUnsent(entry)) return null;
		store.put({
			...entry,
			meal,
			place: back?.place ?? Date.now(),
			order: back?.order,
			sentTo: mealsSentTo(entry)
		} satisfies Waiting);
		return entry.place;
	});

/** Changes the amount of a refused entry that has one. Its values scale to match. */
export const resize = (id: string, amount: number) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (entry?.state !== 'refused') return;
		store.put({ ...entry, values: valuesFor(entry.values, amount) } satisfies Waiting);
	});

/**
 * Lets a refused entry be sent again. If its food is gone, it's sent as the values shown, in place of
 * the food.
 */
export const retry = (id: string) =>
	transact('readwrite', async (store) => {
		const entry = await find(store, id);
		if (entry?.state !== 'refused') return;
		store.put({
			...entry,
			food: entry.problem?.gone ? null : entry.food,
			state: 'waiting',
			problem: undefined
		} satisfies Waiting);
	});

/** Drops what was sent or removed before the days on this device were loaded. */
export const forgetSettled = (before: number) =>
	transact('readwrite', async (store) => {
		for (const { id, settledAt } of await all(store)) {
			if (settledAt && settledAt < before) store.delete(id);
		}
	});

/** Removes everything of one person's. Anyone else's stay for them. */
export const forgetAccount = (account: string) =>
	transact('readwrite', async (store) => {
		for (const entry of await all(store)) if (entry.account === account) store.delete(entry.id);
	});

export const needsSending = ({ state }: Waiting) => state === 'waiting' || state === 'removing';

export const countUnsent = (entries: Waiting[], account: string) =>
	entries.filter((entry) => entry.account === account && isUnsent(entry)).length;
