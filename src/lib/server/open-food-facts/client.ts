/**
 * The only code that calls Open Food Facts. A request carries the barcode or search words, the
 * fields wanted and the User-Agent, and nothing about the person.
 */
import { version } from '../../../../package.json';
import { words } from '../../ui/food-name.ts';
import { productLimit, searchLimit, type MinuteLimit } from './limits.ts';
import { PRODUCT_FIELDS, type RawProduct } from './product.ts';

const ADDRESS = 'https://world.openfoodfacts.org';

/** Open Food Facts' newer search, asked only when `ADDRESS` doesn't answer a search. */
const NEWER_SEARCH = 'https://search.openfoodfacts.org/search';

/** The browser gives up after 10 seconds, so this has to give up first. */
const TIMEOUT = 7000;

/** The old search's share of `TIMEOUT`, so that a slow one leaves the rest for the newer one. */
const OLD_SEARCH_TIMEOUT = 4500;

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
	address: string,
	query: Record<string, string>,
	limit: MinuteLimit,
	signal: AbortSignal
) {
	if (signal.aborted) throw new NoAnswer('down');
	if (!limit.take()) throw new NoAnswer('limited');

	let status: number;
	let body: Record<string, unknown> | null;
	try {
		const response = await fetch(`${address}?${new URLSearchParams(query)}`, {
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
			`${ADDRESS}/api/v3/product/${barcode}.json`,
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

/** What both searches are asked for. */
const SEARCH_FIELDS = { page_size: '20', fields: PRODUCT_FIELDS.join(',') };

async function askOldSearch(typed: string, signal: AbortSignal): Promise<RawProduct[]> {
	const { status, body } = await ask(
		`${ADDRESS}/cgi/search.pl`,
		{
			search_terms: typed,
			search_simple: '1',
			action: 'process',
			json: '1',
			...SEARCH_FIELDS
		},
		searchLimit,
		signal
	);
	if (status !== 200 || !Array.isArray(body.products)) throw new NoAnswer('down');
	return body.products;
}

/**
 * A query for the newer search in which each word has to be in the name or be the brand. Plain
 * words mostly match only the name. Each word is quoted, so that nothing typed is read as syntax,
 * and empty if nothing typed has a letter or digit.
 */
function nameOrBrand(typed: string) {
	return words(typed)
		.map((word) => {
			// Brands are slugs, so "Sainsbury's" is "sainsbury-s", however it's typed.
			const plural = word.length > 1 && word.endsWith('s');
			const stem = plural ? word.slice(0, -1) : word;
			const brands = plural ? [word, `${stem}-s`, stem] : [word, `${stem}-s`];
			return `("${word}" OR ${brands.map((brand) => `brands:"xx:${brand}"`).join(' OR ')})`;
		})
		.join(' ');
}

/**
 * A brand from the newer search, such as "Sainsbury's" for "xx:sainsbury-s". Some are already
 * written as a name, such as "xx:Tesco Finest", and those only lose the prefix.
 */
function brandName(brand: unknown) {
	if (typeof brand !== 'string') return '';
	const name = brand.replace(/^[a-z]{2}:/, '');
	if (!/^[\p{Ll}\p{N}-]+$/u.test(name)) return name;
	return name
		.replace(/(?<=\p{L}{2})-s(?=-|$)/gu, "'s")
		.replaceAll('-', ' ')
		.replace(/(?<= |^)\p{Ll}/gu, (first) => first.toUpperCase());
}

async function askNewerSearch(query: string, signal: AbortSignal): Promise<RawProduct[]> {
	const { status, body } = await ask(
		NEWER_SEARCH,
		{ q: query, ...SEARCH_FIELDS },
		searchLimit,
		signal
	);
	if (status !== 200 || !Array.isArray(body.hits)) throw new NoAnswer('down');
	// Its brands are a list. The first is the one people know the food by.
	return body.hits.map((hit: RawProduct | null) => ({
		...hit,
		brands: brandName(Array.isArray(hit?.brands) ? hit.brands[0] : undefined)
	}));
}

/**
 * The old search usually finds more, but refuses some anonymous requests. When it doesn't answer,
 * the newer one is asked once. Each request counts towards `searchLimit`.
 */
export async function fetchMatches(typed: string): Promise<RawProduct[]> {
	const signal = AbortSignal.timeout(TIMEOUT);
	try {
		const first = AbortSignal.any([signal, AbortSignal.timeout(OLD_SEARCH_TIMEOUT)]);
		return await askOldSearch(typed, first);
	} catch (error) {
		// Asking again when there have been too many requests would only add to them.
		if (!(error instanceof NoAnswer) || error.reason !== 'down') throw error;
		const query = nameOrBrand(typed);
		if (!query) throw error;
		return askNewerSearch(query, signal);
	}
}
