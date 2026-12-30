/** What making a key and making a weight code have in common, on the server. */
import type { RequestEvent } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { MAX_NAME_LENGTH } from '#lib/server/keys/keys.ts';
import { appAddresses } from '#lib/server/oauth/address.ts';
import { withOwnProof } from '#lib/server/two-factor/manage.ts';
import { hasTwoFactor } from '#lib/server/two-factor/store.ts';

/** What both forms need, and what's shown after. */
export const formData = ({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>) => ({
	maxNameLength: MAX_NAME_LENGTH,
	twoFactor: hasTwoFactor(getDb(), locals.user!.id),
	/** Undefined without `ORIGIN`. The page then uses the address it's open at. */
	origin: appAddresses()?.origin,
	/** Only for showing the setup before the page's script has run. */
	askedAt: url.origin
});

export async function readForm(request: Request) {
	const form = await request.formData();
	const read = (name: string) => String(form.get(name) ?? '');
	return {
		name: read('name').trim(),
		scope: read('scope'),
		proof: { password: read('password'), code: read('code') }
	};
}

/**
 * Makes a key or a weight code, if the name will do and the password and 2FA code are right. The
 * name goes first, so a slip in it doesn't use up a code.
 */
export async function makeSecret<T>(
	event: RequestEvent,
	{ name, proof }: Pick<Awaited<ReturnType<typeof readForm>>, 'name' | 'proof'>,
	create: () => T
): Promise<{ made: T } | { problems: { name?: string; password?: string; code?: string } }> {
	const problem = nameProblem(name);
	if (problem) return { problems: { name: problem } };

	const result = await withOwnProof(getDb(), event, event.locals.user!, proof, create);
	if ('problems' in result) return { problems: result.problems };

	// Set here, not in `load`, which doesn't run when the page's script sends the form.
	event.setHeaders({ 'cache-control': 'no-store' });
	return { made: result.done };
}

/** What's wrong with the name of something a person is making, or undefined if it will do. */
export function nameProblem(name: string) {
	if (!name) return 'Enter a name.';
	if (name.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
	if (/\p{Cc}/u.test(name)) return 'Use only letters, numbers and symbols.';
}
