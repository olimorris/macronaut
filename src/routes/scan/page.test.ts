import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { logEntries, offFixes, offFoods, offServings } from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { deleteFood } from '#lib/server/foods/manage.ts';
import type { FoodResult } from '#lib/server/foods/search.ts';
import { liveCalls } from '#lib/server/open-food-facts/no-live-calls.ts';
import {
	BEANS,
	COKE_LONG,
	COKE_SHORT,
	COLA,
	standIn,
	UNKNOWN
} from '#lib/server/open-food-facts/testing.ts';
import { searchLimit } from '#lib/server/open-food-facts/limits.ts';
import AmountPanel from '#lib/ui/AmountPanel.svelte';
import { actions } from '../add/+page.server.ts';
import type { PageData } from './$types';
import { load } from './+page.server.ts';
import Page from './+page.svelte';

let db: Db;
let ann: number;
let ben: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const TODAY = '2026-12-26';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	ben = addUser(db);
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	db.$client.close();
});

function event(userId: number, path: string, fields?: Record<string, string>) {
	const made = new Device().event(path, fields);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	return made as never;
}

interface Reply {
	status?: number;
	data?: { message: string };
	food?: FoodResult | null;
	barcode?: string;
	matches?: { barcode: string; name: string }[];
	foods?: { last?: number }[];
}

const send = async (action: string, fields: Record<string, string>, userId = ann) =>
	(await actions[action](event(userId, '/add', fields))) as Reply;

const scan = (barcode: string, userId = ann) => send('lookup', { barcode }, userId);

const create = (fields: Record<string, string>, userId = ann) =>
	send('create', { name: 'Soup', per: 'g', calories: '50', ...fields }, userId);

const refresh = (food: FoodResult) => send('refresh', { foodId: String(food.id) });

const savedFoods = () => db.select().from(offFoods).all();
const savedPortions = () =>
	db.select({ name: offServings.name, multiplier: offServings.multiplier }).from(offServings).all();

describe('looking up a barcode', () => {
	test("a second person's scan comes from the install, without asking again", async () => {
		const requests = standIn();

		const first = await scan(BEANS);
		expect(first.food).toMatchObject({
			source: 'off',
			name: 'In a rich tomato sauce',
			calories: 81.5,
			portions: [
				{ name: '1 portion', multiplier: 2 },
				{ name: 'Half pack', multiplier: 1 }
			]
		});
		expect(requests).toHaveLength(1);

		expect(await scan(BEANS, ben)).toEqual(first);
		expect(requests).toHaveLength(1);
		expect(savedFoods()).toHaveLength(1);
	});

	test('a scanned food can be logged for the day and meal it was scanned for', async () => {
		standIn();
		const { food } = await scan(BEANS);

		await send('add', {
			id: crypto.randomUUID(),
			day: '2026-12-25',
			meal: 'lunch',
			source: 'off',
			foodId: String(food!.id),
			amount: '200'
		});

		expect(db.select().from(logEntries).get()).toMatchObject({
			day: '2026-12-25',
			meal: 'lunch',
			calories: 163,
			offFoodId: food!.id
		});
	});

	test.each(['', '123', '5000157024856', 'beans'])(
		'"%s" is refused without asking Open Food Facts',
		async (barcode) => {
			const requests = standIn();
			expect(await scan(barcode)).toMatchObject({ status: 400 });
			expect(requests).toEqual([]);
		}
	);

	const COKE_FORMS = [COKE_LONG, COKE_LONG.slice(1), COKE_SHORT];

	test.each(COKE_FORMS)('once %s is saved, every form of it finds it', async (scanned) => {
		const requests = standIn({ products: { [COKE_LONG]: { product_name: 'Coke' } } });

		const { food } = await scan(scanned);

		expect(food).toMatchObject({ name: 'Coke' });
		for (const form of COKE_FORMS) expect((await scan(form, ben)).food?.id).toBe(food!.id);
		expect(requests).toHaveLength(1);
	});

	test.each(COKE_FORMS)('a food created with %s is found by every form of it', async (written) => {
		const requests = standIn();
		const { food } = await create({ barcode: written });

		for (const form of COKE_FORMS) {
			expect((await scan(form, ben)).food).toMatchObject({ source: 'created', id: food!.id });
		}
		expect(requests).toEqual([]);
	});

	test('a product Open Food Facts only knows by its short barcode is found', async () => {
		standIn();
		expect((await scan(COKE_LONG)).food).toMatchObject({ name: 'Coke Original Taste' });
		expect(savedFoods()).toMatchObject([{ barcode: COKE_LONG }]);
	});

	test('a saved food beats a created one, and picking a search result skips created ones', async () => {
		standIn();
		await create({ barcode: BEANS });
		expect((await scan(BEANS)).food).toMatchObject({ source: 'created' });

		const picked = await send('lookup', { barcode: BEANS, source: 'off' });
		expect(picked.food).toMatchObject({ source: 'off' });
		expect((await scan(BEANS)).food).toMatchObject({ source: 'off' });
	});

	test("among created foods, a person's own comes first and then the newest", async () => {
		const requests = standIn();
		const old = await create({ name: 'Old', barcode: UNKNOWN });
		const recent = await create({ name: 'New', barcode: UNKNOWN }, ben);
		const cat = addUser(db);

		expect((await scan(UNKNOWN)).food?.name).toBe('Old');
		expect((await scan(UNKNOWN, cat)).food?.name).toBe('New');

		// A deleted one is as good as gone.
		deleteFood(db, ann, old.food!.id);
		expect((await scan(UNKNOWN)).food?.name).toBe('New');
		deleteFood(db, ben, recent.food!.id);
		expect(requests).toEqual([]);
		expect((await scan(UNKNOWN)).food).toBeNull();
		expect(requests).toHaveLength(1);
	});

	test('one that nobody has is not found, until someone creates it', async () => {
		const requests = standIn();
		expect(await scan(UNKNOWN)).toEqual({ food: null, barcode: UNKNOWN });
		expect(savedFoods()).toEqual([]);

		await create({ barcode: UNKNOWN });

		expect((await scan(UNKNOWN, ben)).food).toMatchObject({ source: 'created', name: 'Soup' });
		expect(requests).toHaveLength(1);
	});

	test('a product with no name is not found, and is not saved', async () => {
		standIn({ products: { [BEANS]: { product_name: '' } } });
		expect((await scan(BEANS)).food).toBeNull();
		expect(savedFoods()).toEqual([]);
	});
});

describe('the brand', () => {
	const PRINGLES = { product_name: 'Sour Cream & Onion', brands: 'Pringles, Kellogg’s' };

	/** Beans saved before brands were kept, which Ann has fixed. */
	async function older() {
		standIn();
		const { food } = await scan(BEANS);
		db.update(offFoods).set({ brand: null }).run();
		db.insert(offFixes).values({ userId: ann, foodId: food!.id, calories: 99 }).run();
		return food!;
	}

	const everythingSaved = () => [savedFoods(), savedPortions(), db.select().from(offFixes).all()];

	test.each<Record<string, string>>([{}, { source: 'off' }])(
		'is saved apart from the name (%j)',
		async (how) => {
			standIn({ products: { [BEANS]: PRINGLES } });

			const { food } = await send('lookup', { barcode: BEANS, ...how });

			expect(food).toMatchObject({ brand: 'Pringles', name: 'Sour Cream & Onion' });
			expect(savedFoods()).toMatchObject([{ brand: 'Pringles', name: 'Sour Cream & Onion' }]);
		}
	);

	test.each([
		['Pringles', PRINGLES],
		['', { product_name: 'New name', nutriments: { 'energy-kcal_100g': 1 } }]
	])('of an older food is filled in once, as %j, and nothing else changes', async (brand, now) => {
		await older();
		const [[food], ...rest] = everythingSaved();
		const requests = standIn({ products: { [BEANS]: now } });

		const { food: shown } = await scan(BEANS);

		expect(shown).toMatchObject({ brand, name: 'In a rich tomato sauce', calories: 99 });
		expect(everythingSaved()).toEqual([[{ ...food, brand }], ...rest]);
		expect((await scan(BEANS, ben)).food).toMatchObject({ brand });
		expect(requests).toHaveLength(1);
	});

	test.each([
		['is down', { instead: () => new Response('Sorry', { status: 502 }) }],
		['says there were too many requests', { instead: () => new Response('', { status: 429 }) }],
		['no longer has it', { products: { [BEANS]: undefined } }]
	])('of an older food can wait when Open Food Facts %s', async (_, answers) => {
		const { id } = await older();
		const before = everythingSaved();
		standIn(answers);

		expect((await scan(BEANS)).food).toMatchObject({ id, name: 'In a rich tomato sauce' });
		expect(everythingSaved()).toEqual(before);

		standIn();
		expect((await scan(BEANS)).food).toMatchObject({ brand: 'HEINZ BEANZ' });
	});

	test('of an older food can wait when this minute has no requests left', async () => {
		const { id } = await older();
		const requests = standIn();
		for (let i = 0; i < 15; i++) await scan(UNKNOWN);

		expect((await scan(BEANS)).food).toMatchObject({ id, brand: null });
		expect(requests).toHaveLength(15);
	});
});

describe('the alcohol and caffeine of a food saved before they were kept', () => {
	const LAGER = {
		...{ product_name: 'Lager', brands: 'Brewer', nutrition_data_per: '100ml' },
		...{ serving_size: '1 can (330 ml)', serving_quantity: 330, serving_quantity_unit: 'ml' },
		nutriments: { 'energy-kcal_100g': 41 }
	};
	const NOW = {
		...{ product_name: 'New name', brands: 'New brand', nutrition_data_per: '100ml' },
		nutriments: { 'energy-kcal_100g': 1, alcohol_100g: 5, caffeine_100g: 0.032 }
	};

	/** A lager as an upgrade leaves it, which Ann has fixed. */
	async function older(values: Partial<typeof offFoods.$inferInsert> = {}) {
		standIn({ products: { [BEANS]: LAGER } });
		const { food } = await scan(BEANS);
		db.update(offFoods)
			.set({ alcohol: null, caffeine: null, askedAlcoholCaffeine: false, ...values })
			.run();
		db.insert(offFixes).values({ userId: ann, foodId: food!.id, calories: 99 }).run();
	}

	const everythingSaved = () => [savedFoods(), savedPortions(), db.select().from(offFixes).all()];

	test.each([
		['both', NOW, { alcohol: 3.945, caffeine: 32 }],
		['neither', LAGER, { alcohol: null, caffeine: null }]
	])('is asked for once, when the answer has %s', async (_, now, values) => {
		await older();
		const [[food], ...rest] = everythingSaved();
		const requests = standIn({ products: { [BEANS]: now } });

		expect((await scan(BEANS)).food).toMatchObject({ name: 'Lager', calories: 99, ...values });
		expect((await scan(BEANS, ben)).food).toMatchObject({ calories: 41, ...values });

		expect(requests).toHaveLength(1);
		expect(everythingSaved()).toEqual([
			[{ ...food, ...values, askedAlcoholCaffeine: true }],
			...rest
		]);
	});

	test('comes in the same request as a missing brand', async () => {
		await older({ brand: null });
		const requests = standIn({ products: { [BEANS]: NOW } });

		const { food } = await scan(BEANS);
		await scan(BEANS);

		expect(food).toMatchObject({ name: 'Lager', brand: 'New brand', alcohol: 3.945 });
		expect(requests).toHaveLength(1);
	});

	test('goes by the unit the food was saved in, whatever it is now', async () => {
		await older({ per: 'g' });
		standIn({ products: { [BEANS]: NOW } });

		expect((await scan(BEANS)).food).toMatchObject({ per: 'g', alcohol: null, caffeine: 32 });
	});

	test("leaves someone's own figures alone", async () => {
		await older();
		db.update(offFixes)
			.set({ alcohol: 4, madeUnknown: ['caffeine'] })
			.run();
		standIn({ products: { [BEANS]: NOW } });

		expect((await scan(BEANS)).food).toMatchObject({ alcohol: 4, caffeine: null });
		expect((await scan(BEANS, ben)).food).toMatchObject({ alcohol: 3.945, caffeine: 32 });
	});

	test('can wait when the request fails, and the next scan asks again', async () => {
		await older();
		const before = everythingSaved();
		standIn({ instead: () => new Response('Sorry', { status: 502 }) });

		expect((await scan(BEANS)).food).toMatchObject({ name: 'Lager', alcohol: null });
		expect(everythingSaved()).toEqual(before);

		standIn({ products: { [BEANS]: NOW } });
		expect((await scan(BEANS)).food).toMatchObject({ alcohol: 3.945, caffeine: 32 });
	});

	test('comes with a refresh too, and then a scan needs no request', async () => {
		await older();
		const requests = standIn({ products: { [BEANS]: NOW } });

		const { food } = await refresh({ id: savedFoods()[0].id } as FoodResult);
		await scan(BEANS);

		expect(food).toMatchObject({ name: 'New name', alcohol: 3.945, caffeine: 32 });
		expect(requests).toHaveLength(1);
	});
});

describe('refreshing a food', () => {
	/** Beans that both people have logged, and Ann has fixed. */
	async function beans() {
		standIn();
		const { food } = await scan(BEANS);
		db.insert(offFixes)
			.values({ userId: ann, foodId: food!.id, calories: 99, madeUnknown: ['salt'] })
			.run();
		for (const userId of [ann, ben]) {
			const entry = { day: TODAY, meal: 'dinner', source: 'off', foodId: String(food!.id) };
			await send('add', { ...entry, id: crypto.randomUUID(), amount: '200' }, userId);
		}
		return food!;
	}

	const fixesAndEntries = () => [
		db.select().from(offFixes).all(),
		db.select().from(logEntries).all()
	];

	test('updates the shared food in place, and leaves fixes and entries as they were', async () => {
		const food = await beans();
		const before = fixesAndEntries();
		expect(before.map((rows) => rows.length)).toEqual([1, 2]);
		const now = {
			product_name: 'New beans',
			brands: 'New brand',
			nutriments: { 'energy-kcal_100g': 70, proteins_100g: 4 },
			product_quantity: 415,
			product_quantity_unit: 'g'
		};
		standIn({ products: { [BEANS]: now } });

		const { food: shown } = await refresh(food);

		expect(shown).toMatchObject({
			id: food.id,
			name: 'New beans',
			brand: 'New brand',
			calories: 99,
			protein: 4
		});
		expect(savedFoods()).toMatchObject([
			{ id: food.id, brand: 'New brand', calories: 70, protein: 4, salt: null }
		]);
		expect(savedPortions()).toEqual([
			{ name: 'Half pack', multiplier: 2.075 },
			{ name: 'Whole pack', multiplier: 4.15 }
		]);
		expect(fixesAndEntries()).toEqual(before);
	});

	test.each([
		['is down', { instead: () => new Response('Sorry', { status: 502 }) }],
		['no longer has it', { products: { [BEANS]: undefined } }],
		['no longer has its name', { products: { [BEANS]: {} } }]
	])('changes nothing when Open Food Facts %s', async (_, answers) => {
		const food = await beans();
		const before = [savedFoods(), savedPortions(), fixesAndEntries()];
		standIn(answers);

		expect((await refresh(food)).status).toBeGreaterThanOrEqual(400);

		expect([savedFoods(), savedPortions(), fixesAndEntries()]).toEqual(before);
	});
});

describe('searching Open Food Facts', () => {
	test('lists what it finds without saving it, until one is picked', async () => {
		const requests = standIn();

		const { matches } = await send('searchOff', { q: 'heinz beans' });

		// Two of the six have barcodes with a wrong check digit, so they couldn't be opened.
		expect(matches).toHaveLength(4);
		expect(matches).toContainEqual({
			barcode: BEANS,
			name: 'In a rich tomato sauce',
			brand: 'HEINZ BEANZ',
			per: 'g',
			calories: 81.5
		});
		expect(requests[0].url.searchParams.get('search_terms')).toBe('heinz beans');
		expect(savedFoods()).toEqual([]);

		await send('lookup', { barcode: BEANS, source: 'off' });
		expect(savedFoods()).toMatchObject([{ barcode: BEANS }]);
	});

	const NEWER = 'https://search.openfoodfacts.org/search';

	/** What `search.pl` sends when it refuses an anonymous search. */
	const refused = () =>
		new Response('<!DOCTYPE html><title>Page accessible to users with an account</title>', {
			status: 503,
			headers: { 'content-type': 'text/html' }
		});

	const unreachable = () => Promise.reject(new TypeError('fetch failed'));

	const never = (signal: AbortSignal) =>
		new Promise<Response>((_, stop) => signal.addEventListener('abort', () => stop(signal.reason)));

	/** Every timeout runs ten times as fast. */
	const hurry = () =>
		vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
			const soon = new AbortController();
			setTimeout(() => soon.abort(new DOMException('Too slow', 'TimeoutError')), ms / 10);
			return soon.signal;
		});

	const asked = (requests: { url: URL }[]) =>
		requests.map(({ url }) => `${url.origin}${url.pathname}`);

	test.each([
		['refuses with a web page', refused],
		['breaks', () => new Response('Sorry', { status: 500 })],
		['answers with an error', () => Response.json({ products: [] }, { status: 403 })],
		['sends a web page', () => new Response('<html>Back soon</html>')],
		['sends no products', () => Response.json({})],
		['cannot be reached', unreachable]
	])('when the old search %s, the newer one is asked once', async (_, oldSearch) => {
		const requests = standIn({ oldSearch });

		const { matches } = await send('searchOff', { q: 'sainsburys houmous' });

		expect(asked(requests)).toEqual(['https://world.openfoodfacts.org/cgi/search.pl', NEWER]);
		expect(matches).toContainEqual({
			barcode: '00390804',
			name: 'Seeded Houmous',
			brand: "Sainsbury's",
			per: 'g',
			calories: 232
		});
		expect(savedFoods()).toEqual([]);
	});

	test('an old search that finds nothing is believed', async () => {
		const requests = standIn({ oldSearch: () => Response.json({ products: [] }) });

		expect(await send('searchOff', { q: 'beans' })).toEqual({ matches: [] });
		expect(requests).toHaveLength(1);
	});

	test('the newer search is asked for each word in the name or the brand', async () => {
		const requests = standIn({ oldSearch: refused });

		await send('searchOff', { q: 'Sainsburys houmous' });

		expect(Object.fromEntries(requests[1].url.searchParams)).toEqual({
			q:
				'("sainsburys" OR brands:"xx:sainsburys" OR brands:"xx:sainsbury-s" OR brands:"xx:sainsbury") ' +
				'("houmous" OR brands:"xx:houmous" OR brands:"xx:houmou-s" OR brands:"xx:houmou")',
			page_size: '20',
			fields: requests[0].url.searchParams.get('fields')
		});
	});

	test.each(['sainsburys', "sainsbury's", 'Sainsbury’s', 'sainsbury'])(
		'"%s" asks for the brand as the newer search writes it',
		async (q) => {
			const requests = standIn({ oldSearch: refused });
			await send('searchOff', { q });
			expect(requests[1].url.searchParams.get('q')).toContain('brands:"xx:sainsbury-s"');
		}
	);

	test('what is typed reaches the newer search only as quoted words', async () => {
		const requests = standIn({ oldSearch: refused });

		await send('searchOff', { q: 'houmous: ( AND "tea* brands:x' });

		const quoted = (word: string, ...brands: string[]) =>
			`("${word}" OR ${brands.map((brand) => `brands:"xx:${brand}"`).join(' OR ')})`;
		expect(requests[1].url.searchParams.get('q')).toBe(
			[
				quoted('houmous', 'houmous', 'houmou-s', 'houmou'),
				quoted('and', 'and', 'and-s'),
				quoted('tea', 'tea', 'tea-s'),
				quoted('brands', 'brands', 'brand-s', 'brand'),
				quoted('x', 'x', 'x-s')
			].join(' ')
		);
	});

	test('words with no letter or digit are not sent to the newer search', async () => {
		const requests = standIn({ oldSearch: refused });

		expect(await send('searchOff', { q: '*:()' })).toMatchObject({ status: 503 });
		expect(requests).toHaveLength(1);
	});

	test.each<[unknown, string]>([
		[['xx:sainsbury-s', 'xx:so-organic'], "Sainsbury's"],
		[['xx:tesco'], 'Tesco'],
		[['xx:Tesco Finest'], 'Tesco Finest'],
		[[], ''],
		[undefined, '']
	])('the brands %j from the newer search show as "%s"', async (brands, brand) => {
		const hit = { code: BEANS, product_name: 'Beans', brands };
		const requests: unknown[] = standIn({
			instead: () => (requests.length === 1 ? refused() : Response.json({ hits: [hit], count: 1 }))
		});

		expect((await send('searchOff', { q: 'beans' })).matches).toMatchObject([{ brand }]);
	});

	test.each([
		['refuses the words', () => Response.json({ errors: [] }, { status: 400 })],
		['refuses with a web page', refused],
		['cannot be reached', unreachable]
	])('when the newer search also %s, it is down and not empty', async (_, answer) => {
		const requests = standIn({ instead: answer });

		const reply = await send('searchOff', { q: 'beans' });

		expect(reply).toMatchObject({ status: 503 });
		expect(reply).not.toHaveProperty('matches');
		expect(requests).toHaveLength(2);
	});

	test('a slow old search leaves time for the newer one', async () => {
		const timeout = hurry();
		const requests = standIn({ oldSearch: never });

		expect((await send('searchOff', { q: 'houmous' })).matches).not.toEqual([]);

		expect(requests).toHaveLength(2);
		const [both, old] = timeout.mock.calls.map(([ms]) => ms);
		expect(both).toBe(7000);
		expect(both - old).toBeGreaterThanOrEqual(2000);
	});

	test('two slow searches are given up on together', async () => {
		const timeout = hurry();
		const signals: AbortSignal[] = [];
		standIn({
			instead: (signal) => {
				signals.push(signal);
				return never(signal);
			}
		});

		expect(await send('searchOff', { q: 'beans' })).toMatchObject({ status: 503 });

		// The newer search has no time of its own, only what's left of the 7 seconds.
		expect(timeout).toHaveBeenCalledTimes(2);
		expect(signals[1]).toBe(timeout.mock.results[0].value);
	});

	test('the newer search is told no more than the old one', async () => {
		vi.stubEnv('OPEN_FOOD_FACTS_CONTACT', 'food@example.com');
		const requests = standIn({ oldSearch: refused });

		await send('searchOff', { q: 'beans' });

		expect([...requests[1].headers]).toEqual([...requests[0].headers]);
		expect([...requests[1].headers.keys()]).toEqual(['user-agent']);
		expect([...requests[1].url.searchParams.keys()]).toEqual(['q', 'page_size', 'fields']);
	});

	test("the app's own search never asks it", async () => {
		const requests = standIn();
		await send('search', { q: 'beans' });
		expect(requests).toEqual([]);
	});
});

describe('being a good guest', () => {
	test('at most 15 products are asked for in any minute, by everyone, refreshes included', async () => {
		vi.useFakeTimers({ toFake: ['performance'] });
		const requests = standIn();
		const { food } = await scan(BEANS);
		for (let i = 0; i < 7; i++) await refresh(food!);
		vi.advanceTimersByTime(30_000);
		for (let i = 0; i < 7; i++) await scan(UNKNOWN, ben);
		expect(requests).toHaveLength(15);

		for (const refused of [await scan(UNKNOWN), await scan(UNKNOWN, ben), await refresh(food!)]) {
			expect(refused.data?.message).toContain('Try again in a minute');
		}
		expect(requests).toHaveLength(15);
		// What's saved needs no request.
		expect((await scan(BEANS)).food).toEqual(food);

		// The first eight are over a minute old now, and the other seven aren't.
		vi.advanceTimersByTime(30_001);
		for (let i = 0; i < 9; i++) await scan(UNKNOWN);
		expect(requests).toHaveLength(23);
	});

	test('at most 10 searches in any minute, counted apart from products', async () => {
		vi.useFakeTimers({ toFake: ['performance'] });
		const requests = standIn();
		for (let i = 0; i < 10; i++) await send('searchOff', { q: 'beans' }, i % 2 ? ann : ben);

		const refused = await send('searchOff', { q: 'beans' });
		expect(refused.data?.message).toContain('Try again in a minute');
		expect(requests).toHaveLength(10);
		expect((await scan(BEANS)).food).toBeTruthy();

		vi.advanceTimersByTime(60_001);
		expect((await send('searchOff', { q: 'beans' })).matches).toBeTruthy();
	});

	test('a refused search uses two of the 10, and the newer one is not sent without one', async () => {
		vi.useFakeTimers({ toFake: ['performance'] });
		const requests = standIn({ oldSearch: () => new Response('Sorry', { status: 503 }) });
		for (let i = 0; i < 4; i++) await send('searchOff', { q: 'beans' });
		expect(requests).toHaveLength(8);
		searchLimit.take();

		const last = await send('searchOff', { q: 'beans' });

		expect(last).toMatchObject({ status: 429 });
		expect(last.data?.message).toContain('Try again in a minute');
		expect(requests).toHaveLength(9);
		expect(await send('searchOff', { q: 'beans' })).toMatchObject({ status: 429 });
		expect(requests).toHaveLength(9);
	});

	test('a search that is told there were too many requests is not asked elsewhere', async () => {
		const requests = standIn({ oldSearch: () => new Response('', { status: 429 }) });

		expect(await send('searchOff', { q: 'beans' })).toMatchObject({ status: 429 });
		expect(requests).toHaveLength(1);
	});

	test.each([
		['refuses', () => new Response('Forbidden', { status: 403 }), 503],
		['breaks', () => new Response('Sorry', { status: 500 }), 503],
		['answers 404 without saying why', () => new Response('Not here', { status: 404 }), 503],
		['sends a web page', () => new Response('<html>Back soon</html>'), 503],
		['cannot be reached', () => Promise.reject(new TypeError('fetch failed')), 503],
		['says there were too many requests', () => new Response('', { status: 429 }), 429]
	])('when it %s, the person is told that, not "not found"', async (_, instead, status) => {
		standIn();
		const { food } = await scan(COLA);
		standIn({ instead });

		for (const reply of [await scan(BEANS), await send('searchOff', { q: 'beans' })]) {
			expect(reply).toMatchObject({ status, data: { message: expect.any(String) } });
			expect(reply).not.toHaveProperty('food');
		}
		expect((await scan(COLA)).food).toEqual(food);
	});

	test('a slow answer is given up on before the browser gives up', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
			const soon = new AbortController();
			setTimeout(() => soon.abort(), 5);
			return soon.signal;
		});
		standIn({
			instead: (signal) =>
				new Promise((_, stop) => signal.addEventListener('abort', () => stop(signal.reason)))
		});

		expect(await scan(BEANS)).toMatchObject({ status: 503 });
		expect(timeout.mock.calls[0][0]).toBeLessThan(10_000);
	});

	test('a request says which app it is and what it wants, and nothing else', async () => {
		const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
		vi.stubEnv('OPEN_FOOD_FACTS_CONTACT', '');
		const requests = standIn();
		await scan(BEANS);
		await send('searchOff', { q: 'beans' });

		for (const { headers } of requests) {
			expect([...headers]).toEqual([['user-agent', `Macronaut/${version}`]]);
		}
		expect([...requests[0].url.searchParams.keys()]).toEqual(['fields']);

		vi.stubEnv('OPEN_FOOD_FACTS_CONTACT', 'food@example.com');
		await scan(COLA);
		expect(requests[2].headers.get('user-agent')).toBe(`Macronaut/${version} (food@example.com)`);
	});
});

test('a test that would call the live service fails', async () => {
	expect(await scan(BEANS)).toMatchObject({ status: 503 });

	// Anything left in this list fails the test when it ends, so it's emptied here.
	expect(liveCalls.splice(0)).toEqual([expect.stringContaining(`/product/${BEANS}.json`)]);
});

test('a scan, a search and a search pick come with the amount last logged', async () => {
	standIn();
	const { food } = await scan(BEANS);
	expect(await scan(BEANS)).not.toHaveProperty('amount');

	const entry = { day: '2026-12-01', meal: 'lunch', source: 'off', foodId: String(food!.id) };
	await send('add', { ...entry, id: crypto.randomUUID(), amount: '150' });

	expect(await scan(BEANS)).toMatchObject({ amount: 150 });
	expect(await scan(BEANS, ben)).not.toHaveProperty('amount');
	expect(await send('lookup', { barcode: BEANS, source: 'off' })).toMatchObject({ amount: 150 });
	expect(await send('search', { q: 'tomato' })).toMatchObject({ foods: [{ last: 150 }] });
	expect((await send('search', { q: 'tomato' }, ben)).foods?.[0].last).toBeUndefined();
});

test('the screen goes back to the same day and meal, and has no barcode field yet', async () => {
	const data = (await load(event(ann, '/scan?day=2026-12-24&meal=lunch'))) as PageData;
	const { body } = render(Page, { props: { data } });

	expect(data).toMatchObject({ day: '2026-12-24', meal: 'lunch' });
	expect(body).toContain('href="/add?day=2026-12-24&amp;meal=lunch"');
	expect(body).toContain('Type the barcode');
	expect(body).not.toContain('Look it up');
});

test('the amount panel credits Open Food Facts and can refresh its foods, and only its', async () => {
	standIn();
	const { food } = await scan(BEANS);
	const { food: soup } = await create({});
	for (const sheet of [false, true]) {
		const panel = (food: FoodResult) =>
			render(AmountPanel, { props: { food, meal: 'dinner', sheet, onadd: async () => {} } }).body;

		expect(panel(food!)).toContain(`href="https://world.openfoodfacts.org/product/${BEANS}"`);
		expect(panel(food!)).toContain('href="https://opendatacommons.org/licenses/odbl/1-0/"');
		expect(panel(food!)).toContain('Refresh from Open Food Facts');
		expect(panel(soup!)).not.toContain('Open Food Facts');
	}
});
