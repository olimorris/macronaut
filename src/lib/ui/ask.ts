/** Asking the server something from a page, without changing the log. */
import { goto } from '$app/navigation';
import { lostConnection } from '#lib/offline/connection.svelte.ts';
import { post } from './log.svelte.ts';

export type Answer =
	{ data: Record<string, unknown>; problem?: never } | { data?: never; problem: string };

/** Calls an action on the Add food page, and says plainly why there's no answer when there isn't. */
export async function ask(action: string, fields: Record<string, string>): Promise<Answer> {
	const body = new FormData();
	for (const [name, value] of Object.entries(fields)) body.append(name, value);
	const reply = await post(action, body).catch(() => null);

	if (reply?.type === 'success') return { data: reply.data ?? {} };
	if (reply?.type === 'failure') return { problem: String(reply.data?.message) };
	// Signed out. The location comes from the server, so it's already resolved.
	// eslint-disable-next-line svelte/no-navigation-without-resolve
	if (reply?.type === 'redirect') await goto(reply.location);
	if (!reply) await lostConnection();
	return { problem: "That didn't work. Check your connection, then try again." };
}
