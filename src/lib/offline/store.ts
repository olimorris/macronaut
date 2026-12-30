/**
 * The only code that keeps days on the device, and the lists of what can be added. They belong to
 * one account, and can be fetched again. Entries waiting to be sent can't, so those are in
 * `queue.ts`. See
 * docs/adr/0020-the-last-7-days-are-kept-on-the-device-for-one-account-at-a-time.md.
 *
 * The service worker writes the days, and a page writes the lists. Each function is one transaction,
 * so a write for one account can't land after a change to another.
 */
import { database, result } from './database.ts';
import { FORMAT, LISTS_FORMAT, NOBODY, type DaysReply, type Lists } from './format.ts';

const transact = database('macronaut-offline', 'offline');

/** Whose device this is. `changes` goes up whenever that might have changed. */
export interface Owner {
	account: string | null;
	changes: number;
}

export interface SavedDays extends DaysReply {
	/** When the server was asked for them, in milliseconds. */
	updatedAt: number;
}

const nobody: Owner = { account: null, changes: 0 };

export const owner = () => transact('readonly', readOwner);

/**
 * Takes in whose reply just arrived, and removes the days of anyone else. `before` is `owner()`
 * from before the request was sent. Returns the owner if it's them, to pass to `saveDays`.
 *
 * A reply can arrive after someone has signed out, and still name them. If the owner has changed
 * since the request was sent, the name isn't believed.
 */
export const updateOwner = (account: string, before: Owner): Promise<Owner | null> =>
	transact('readwrite', async (store) => {
		const current = await readOwner(store);
		const named = account === NOBODY ? null : account;
		if (named === current.account) return named ? current : null;

		const believed = current.changes === before.changes ? named : null;
		const next = replaceOwnerAndClear(store, current, believed);
		return believed ? next : null;
	});

/** Removes everything saved, and refuses any update that's still on its way. */
export const forgetDays = () =>
	transact('readwrite', async (store) => {
		replaceOwnerAndClear(store, await readOwner(store), null);
	});

/** Replaces the saved days, unless the owner has changed since `expected`. */
export const saveDays = (expected: Owner, days: SavedDays) =>
	transact('readwrite', async (store) => {
		const current = await readOwner(store);
		if (current.account === expected.account && current.changes === expected.changes) {
			store.put(days, 'days');
		}
	});

/** The saved days, or null if there are none that this version understands. */
export const readDays = () =>
	transact('readwrite', async (store): Promise<SavedDays | null> => {
		const saved: SavedDays | undefined = await result(store.get('days'));
		if (!saved) return null;
		if (saved.format === FORMAT) return saved;
		store.delete('days');
		return null;
	});

/** Lists carry the owner's `changes`. */
type SavedLists = Lists & { changes: number };

/** Replaces the saved lists, unless the owner has changed since `expected`. */
export const saveLists = (expected: Owner, { format, often, meals }: Lists) =>
	transact('readwrite', async (store) => {
		const { account, changes } = await readOwner(store);
		if (account === expected.account && changes === expected.changes) {
			store.put({ format, often, meals, changes } satisfies SavedLists, 'lists');
		}
	});

/** Whose device this is, with their lists if there are any that this version understands. */
export const readLists = () =>
	transact('readonly', async (store) => {
		const { account, changes } = await readOwner(store);
		const saved: SavedLists | undefined = await result(store.get('lists'));
		// A service worker from before there were lists doesn't delete them when the owner changes.
		const usable = saved?.format === LISTS_FORMAT && saved.changes === changes;
		return { account, lists: usable && account ? (saved as Lists) : null };
	});

/** When the saved days were asked for, whichever version saved them. Zero if there are none. */
export const daysUpdatedAt = () =>
	transact('readonly', async (store) => {
		const saved: SavedDays | undefined = await result(store.get('days'));
		return saved?.updatedAt ?? 0;
	});

function replaceOwnerAndClear(
	store: IDBObjectStore,
	{ changes }: Owner,
	account: string | null
): Owner {
	const next = { account, changes: changes + 1 };
	store.delete('days');
	store.delete('lists');
	store.put(next, 'owner');
	return next;
}

const readOwner = async (store: IDBObjectStore): Promise<Owner> =>
	(await result(store.get('owner'))) ?? nobody;
