/** Stands in for Open Food Facts in tests, with answers saved from its staging server. */
import { vi } from 'vitest';
import { productLimit, searchLimit } from './limits.ts';
import beans from './responses/beans.json';
import cola from './responses/cola.json';
import notFound from './responses/not-found.json';
import search from './responses/search.json';
import upcE from './responses/upc-e.json';

export const BEANS = beans.product.code;
export const COLA = cola.product.code;
/** Open Food Facts has this can by its short code only, in this stand-in. */
export const COKE_SHORT = upcE.product.code;
export const COKE_LONG = '0049000006346';
export const UNKNOWN = notFound.code;

export type Request = { url: URL; headers: Headers };

/**
 * Answers every request until `vi.unstubAllGlobals()`, and returns a list of them. `products` adds
 * or replaces products by barcode. `instead` answers in place of all that.
 */
export function standIn({
	products = {},
	instead
}: {
	products?: Record<string, object | undefined>;
	instead?: (signal: AbortSignal) => Response | Promise<Response>;
} = {}): Request[] {
	productLimit.reset();
	searchLimit.reset();
	const known: Record<string, object | undefined> = {
		[BEANS]: beans.product,
		[COLA]: cola.product,
		[COKE_SHORT]: upcE.product,
		...products
	};
	const requests: Request[] = [];

	vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
		const url = new URL(address);
		requests.push({ url, headers: new Headers(init.headers) });
		if (instead) return instead(init.signal!);
		if (url.pathname === '/cgi/search.pl') return Response.json(search);
		const barcode = /^\/api\/v3\/product\/(\d+)\.json$/.exec(url.pathname)?.[1] ?? '';
		const product = known[barcode];
		return product
			? Response.json({ ...beans, code: barcode, product })
			: Response.json(notFound, { status: 404 });
	});
	return requests;
}
