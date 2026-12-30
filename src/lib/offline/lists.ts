/** Keeps what can be added offline: the often-logged foods and the saved meals. */
import { ACCOUNT_HEADER, LISTS_FORMAT, type Lists } from './format.ts';
import { oneAtATime } from './once.ts';
import { owner, saveLists, updateOwner } from './store.ts';

/** Fetches and saves them. The checks are the service worker's own for the days. */
export const updateLists = oneAtATime(async () => {
	const before = await owner();
	const reply = await fetch('/api/lists', {
		cache: 'no-store',
		signal: AbortSignal.timeout(10_000)
	});
	const account = reply.headers.get(ACCOUNT_HEADER);
	if (!account) return;
	const current = await updateOwner(account, before);
	if (!current || !reply.ok) return;
	const lists = (await reply.json()) as Lists;
	// A newer server's lists are left for the newer version of the app.
	if (lists.format === LISTS_FORMAT) await saveLists(current, lists);
});
