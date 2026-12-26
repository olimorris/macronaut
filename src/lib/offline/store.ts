/**
 * The only code that keeps days on the device. They're in IndexedDB, and belong to one account.
 * See docs/adr/0010-the-last-7-days-are-kept-on-the-device-for-one-account-at-a-time.md.
 *
 * The service worker writes and pages only read. Each function is one transaction, so two of them
 * can't interleave, even from different tabs or versions of the app.
 */
import { FORMAT, NOBODY, type DaysReply } from './format.ts';

/** Raise `FORMAT` instead of this. A browser refuses to open a database newer than it asks for. */
const DATABASE_VERSION = 1;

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
export const seen = (account: string, before: Owner): Promise<Owner | null> =>
	transact('readwrite', async (store) => {
		const now = await readOwner(store);
		const named = account === NOBODY ? null : account;
		if (named === now.account) return named ? now : null;

		const believed = now.changes === before.changes ? named : null;
		const next = change(store, now, believed);
		return believed ? next : null;
	});

/** Removes every saved day, and refuses any update that's still on its way. */
export const forgetDays = () =>
	transact('readwrite', async (store) => {
		change(store, await readOwner(store), null);
	});

/** Replaces the saved days, unless the owner has changed since `expected`. */
export const saveDays = (expected: Owner, days: SavedDays) =>
	transact('readwrite', async (store) => {
		const now = await readOwner(store);
		if (now.account === expected.account && now.changes === expected.changes) {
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

function change(store: IDBObjectStore, { changes }: Owner, account: string | null): Owner {
	const next = { account, changes: changes + 1 };
	store.delete('days');
	store.put(next, 'owner');
	return next;
}

const readOwner = async (store: IDBObjectStore): Promise<Owner> =>
	(await result(store.get('owner'))) ?? nobody;

/** Resolves once what `work` did is saved. `work` can only wait for the store. */
async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>) {
	const opening = indexedDB.open('macronaut-offline', DATABASE_VERSION);
	opening.onupgradeneeded = () => opening.result.createObjectStore('offline');
	// Opened each time, because iPhones drop a connection that's kept while the app is in the
	// background.
	const database = await result(opening);
	try {
		const transaction = database.transaction('offline', mode);
		const finished = new Promise<void>((done, failed) => {
			transaction.oncomplete = () => done();
			transaction.onabort = () => failed(transaction.error);
		});
		const [value] = await Promise.all([work(transaction.objectStore('offline')), finished]);
		return value;
	} finally {
		database.close();
	}
}

const result = <T>(request: IDBRequest<T>) =>
	new Promise<T>((done, failed) => {
		request.onsuccess = () => done(request.result);
		request.onerror = () => failed(request.error);
	});
