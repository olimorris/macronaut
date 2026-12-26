/** Keeping things in IndexedDB. Each database here has one object store. */

/**
 * Returns a function that runs `work` in one transaction, so two of them can't interleave, even from
 * different tabs or versions of the app. It resolves once what `work` did is saved. `work` can only
 * wait for the store.
 *
 * A browser refuses to open a database newer than the version it asks for, so an old tab would lose
 * its data if the version ever went up. That's why it's always 1.
 */
export const database =
	(name: string, storeName: string, options?: IDBObjectStoreParameters) =>
	async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> => {
		const opening = indexedDB.open(name, 1);
		opening.onupgradeneeded = () => opening.result.createObjectStore(storeName, options);
		// Opened each time, because iPhones drop a connection that's kept while the app is in the
		// background.
		const opened = await result(opening);
		try {
			const transaction = opened.transaction(storeName, mode);
			const finished = new Promise<void>((done, failed) => {
				transaction.oncomplete = () => done();
				transaction.onabort = () => failed(transaction.error);
			});
			const [value] = await Promise.all([work(transaction.objectStore(storeName)), finished]);
			return value;
		} finally {
			opened.close();
		}
	};

export const result = <T>(request: IDBRequest<T>) =>
	new Promise<T>((done, failed) => {
		request.onsuccess = () => done(request.result);
		request.onerror = () => failed(request.error);
	});
