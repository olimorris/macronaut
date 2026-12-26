/**
 * Takes entries that waited on someone's device. Each request names the account that logged the
 * entry, because the session is whoever is signed in now. If they differ, nothing changes and the
 * answer is 409, so the entry goes on waiting for its owner.
 *
 * `src/lib/offline/send.svelte.ts` reads the answers. Only a 422 means the entry was refused.
 */
import { json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { removeEntry } from '#lib/server/log/entries.ts';
import { storeSentEntry } from '#lib/server/log/sent.ts';
import type { RequestEvent, RequestHandler } from './$types';

async function read({ locals, request }: RequestEvent) {
	const body = await request.json().catch(() => null);
	return body?.account === String(locals.user!.id) ? body : undefined;
}

const notTheirs = () => json({ message: 'Someone else logged that' }, { status: 409 });

export const POST: RequestHandler = async (event) => {
	const sent = await read(event);
	if (!sent) return notTheirs();
	const refusal = storeSentEntry(getDb(), event.locals.user!.id, sent);
	return refusal ? json(refusal, { status: 422 }) : json({ done: true });
};

/** Removing one that isn't there is fine, so this can be sent again. */
export const DELETE: RequestHandler = async (event) => {
	const sent = await read(event);
	if (!sent) return notTheirs();
	removeEntry(getDb(), event.locals.user!.id, String(sent.id));
	return json({ done: true });
};
