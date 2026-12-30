/** Whether the open page can reach the server. Only the browser changes it. */
import { ACCOUNT_HEADER } from './format.ts';
import { readDays } from './store.ts';

export const connection = $state<{
	offline: boolean;
	updatedAt: number | null;
	keepPageOpen: boolean;
}>({
	offline: false,
	/** Set while something on an offline page would be lost by opening the page again. */
	keepPageOpen: false,
	/** When the saved days were last updated, if there are any. */
	updatedAt: null
});

/** Call this when something couldn't reach the server. */
export async function lostConnection() {
	const saved = await readDays().catch(() => null);
	connection.updatedAt = saved?.updatedAt ?? null;
	connection.offline = true;
}

/**
 * The account that's signed in, or `NOBODY`. Undefined if Macronaut itself doesn't answer: a proxy
 * or a Wi-Fi sign-in page doesn't count.
 */
export async function askWho(): Promise<string | undefined> {
	try {
		const reply = await fetch('/health', {
			cache: 'no-store',
			signal: AbortSignal.timeout(10_000)
		});
		return (reply.ok && reply.headers.get(ACCOUNT_HEADER)) || undefined;
	} catch {
		return undefined;
	}
}

export const canReachServer = async () => (await askWho()) !== undefined;
