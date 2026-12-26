/**
 * Sends new log entries so that a retry can't store one twice. See
 * docs/adr/0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md.
 */
import type { ActionResult } from '$app/forms';

export type Fields = [name: string, value: string][];

export type Post = (action: string, body: FormData, signal?: AbortSignal) => Promise<ActionResult>;

/** `lost` means the server never answered. */
export type Sent =
	{ ok: true; ids: string[] } | { ok: false; message: string; redirect?: string; lost?: boolean };

const NOT_SENT = "Couldn't save. Check your connection, then try again.";

/**
 * `count` IDs are made before the first try. Until the server answers, sending the same fields
 * again reuses them, whether that's an automatic retry or the person pressing the button again.
 */
export function makeSender(
	post: Post,
	{
		newId = () => crypto.randomUUID() as string,
		wait = 500
	}: { newId?: () => string; wait?: number } = {}
) {
	const unanswered = new Map<string, string[]>();

	return async function send(action: string, fields: Fields, count: number): Promise<Sent> {
		const key = JSON.stringify([action, fields]);
		const ids = unanswered.get(key) ?? Array.from({ length: count }, () => newId());
		unanswered.set(key, ids);

		const body = new FormData();
		for (const [name, value] of fields) body.append(name, value);
		for (const id of ids) body.append('id', id);

		for (let attempt = 1; attempt <= 3; attempt++) {
			if (attempt > 1) await new Promise((done) => setTimeout(done, wait));
			let result: ActionResult;
			try {
				result = await post(action, body);
			} catch {
				continue;
			}
			if (result.type === 'success') {
				unanswered.delete(key);
				return { ok: true, ids };
			}
			if (result.type === 'failure') {
				unanswered.delete(key);
				return { ok: false, message: String(result.data?.message ?? NOT_SENT) };
			}
			if (result.type === 'redirect') {
				return { ok: false, message: NOT_SENT, redirect: result.location };
			}
		}
		return { ok: false, message: NOT_SENT, lost: true };
	};
}
