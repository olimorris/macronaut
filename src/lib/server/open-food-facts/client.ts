/**
 * The only code that calls Open Food Facts. A request carries the barcode or search words, the
 * fields wanted and the User-Agent, and nothing about the person.
 */
import { version } from '../../../../package.json';
import { productLimit, searchLimit, type MinuteLimit } from './limits.ts';
import { PRODUCT_FIELDS, type RawProduct } from './product.ts';

const ADDRESS = 'https://world.openfoodfacts.org';

/** The browser gives up after 10 seconds, so this has to give up first. */
const TIMEOUT = 7000;

/**
 * Why there's no answer. It never means that Open Food Facts doesn't have the product.
 * `limited` is too many requests this minute, whether we stopped or they refused.
 */
export class NoAnswer extends Error {
	constructor(
		readonly reason: 'limited' | 'down',
		options?: ErrorOptions
	) {
		super(`No answer from Open Food Facts: ${reason}`, options);
	}
}

function userAgent() {
	// A header can only hold plain characters, and one that can't be sent would fail every request.
	const contact = (process.env.OPEN_FOOD_FACTS_CONTACT ?? '').replace(/[^\x20-\x7e]/g, '').trim();
	return `Macronaut/${version}${contact ? ` (${contact})` : ''}`;
}

async function ask(
	path: string,
	query: Record<string, string>,
	limit: MinuteLimit,
	signal: AbortSignal
) {
	if (signal.aborted) throw new NoAnswer('down');
	if (!limit.take()) throw new NoAnswer('limited');

	let status: number;
	let body: Record<string, unknown> | null;
	try {
		const response = await fetch(`${ADDRESS}${path}?${new URLSearchParams(query)}`, {
			headers: { 'user-agent': userAgent() },
			signal
		});
		status = response.status;
		if (status === 429) throw new NoAnswer('limited');
		body = await response.json();
	} catch (error) {
		if (error instanceof NoAnswer) throw error;
		throw new NoAnswer('down', { cause: error });
	}
	if (!body || typeof body !== 'object') throw new NoAnswer('down');
	return { status, body };
}

/** What `result.id` says when there's no such food. The second is for a shampoo, say. */
const NOT_FOUND = ['product_not_found', 'product_found_with_a_different_product_type'];

/** The product with the first of these barcodes that Open Food Facts has, or null if it has none. */
export async function fetchProduct(barcodes: string[]): Promise<RawProduct | null> {
	const signal = AbortSignal.timeout(TIMEOUT);
	for (const barcode of barcodes) {
		const { status, body } = await ask(
			`/api/v3/product/${barcode}.json`,
			{ fields: PRODUCT_FIELDS.join(',') },
			productLimit,
			signal
		);
		const result = (body.result as { id?: unknown } | undefined)?.id;
		if (NOT_FOUND.includes(String(result))) continue;
		if (status !== 200 || !body.product) throw new NoAnswer('down');
		return body.product as RawProduct;
	}
	return null;
}

export async function fetchMatches(words: string): Promise<RawProduct[]> {
	// The newer API can't search by name yet.
	const { status, body } = await ask(
		'/cgi/search.pl',
		{
			search_terms: words,
			search_simple: '1',
			action: 'process',
			json: '1',
			page_size: '20',
			fields: PRODUCT_FIELDS.join(',')
		},
		searchLimit,
		AbortSignal.timeout(TIMEOUT)
	);
	if (status !== 200 || !Array.isArray(body.products)) throw new NoAnswer('down');
	return body.products;
}
