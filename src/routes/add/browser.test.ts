import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { db, open, page, press, see, site, startApp, text, use } from '#lib/offline/testing.ts';
import { recipes, savedMeals } from '#lib/server/db/schema.ts';

/** Searching Open Food Facts with Enter, from each search box that offers it. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

// The app runs on its own, so Open Food Facts is replaced as it starts. It only has one houmous.
const HOUMOUS = {
	code: '5012345678900',
	product_name: 'Houmous',
	brands: "Sainsbury's",
	nutrition_data_per: '100g',
	nutriments: { 'energy-kcal_100g': 300 }
};
const STAND_IN = `globalThis.fetch = async (address) => Response.json({
	products: new URL(address).searchParams.get('search_terms').includes('houmous')
		? [${JSON.stringify(HOUMOUS)}]
		: []
})`;
vi.stubEnv('NODE_OPTIONS', `--import data:text/javascript,${encodeURIComponent(STAND_IN)}`);
afterAll(() => {
	vi.unstubAllEnvs();
});
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const NONE = 'No foods in Macronaut match';
const SUGGESTION = "Shops' and brands' foods are in Open Food Facts.";

/** What the page has tried to send, whether or not it got anywhere. */
let sent: string[];
const searches = () => sent.filter((url) => url.endsWith('?/searchOff')).length;

beforeEach(async () => {
	await use();
	sent = [];
	page.on('request', (request) => {
		if (request.method() === 'POST') sent.push(request.url());
	});
});

const type = async (words: string) => {
	const box = await page.waitForSelector('.search input');
	await box!.type(words);
};
const enter = () => page.keyboard.press('Enter');
const gone = (words: string) =>
	vi.waitFor(async () => expect(await text()).not.toContain(words), SOON);
/** Long enough for anything that was going to be sent. */
const pause = () => new Promise((done) => setTimeout(done, 500));
const wide = () => page.setViewport({ width: 1280, height: 800 });

test('Enter searches Open Food Facts once, and typing or an empty box never does', async () => {
	await open('/add?meal=lunch');
	await page.focus('.search input');
	await enter();
	await type("sainsbury's houmous");
	await see(NONE);
	await see(SUGGESTION);
	await pause();
	expect(searches()).toBe(0);
	expect(await page.$eval('.search input', (input) => input.getAttribute('enterkeyhint'))).toBe(
		'search'
	);

	const held = site.hold('/add?/searchOff');
	await enter();
	await held.answered;
	await enter();
	held.release();
	await see('From Open Food Facts');
	await gone(SUGGESTION);
	await see('add it yourself');
	await enter();
	await pause();
	expect(searches()).toBe(1);
});

test('Enter before there are matches still searches, and nothing found is not suggested again', async () => {
	await open('/add?meal=lunch');
	const held = site.hold('/add?/search');
	await type('zzqx');
	await held.answered;
	await enter();
	await see('Open Food Facts has nothing for "zzqx".');
	held.release();
	await see(NONE);
	expect(await text()).not.toContain(SUGGESTION);
	expect(searches()).toBe(1);
});

test('without a connection, Enter sends nothing and Open Food Facts is not suggested', async () => {
	await wide();
	await open('/');
	await type('zzqx');
	await see(SUGGESTION);

	// The server too, as the service worker's requests aren't cut off with the page's.
	await site.set('stopped');
	await page.setOfflineMode(true);
	await gone(SUGGESTION);
	await page.focus('.search input');
	await enter();
	await pause();
	expect(searches()).toBe(0);
});

test("Enter works in Today's search box", async () => {
	await wide();
	await open('/');
	await type('houmous');
	await enter();
	await see('From Open Food Facts');
	expect(searches()).toBe(1);
});

test.each([
	['saved meal', '/meals/new', 'Add a food', savedMeals],
	['recipe', '/recipes/new', 'Add an ingredient', recipes]
])('Enter searches from the %s editor without saving it', async (_, path, add, table) => {
	await open(path);
	await press(`::-p-aria([name="${add}"][role="button"])`);
	await type('houmous');
	await enter();
	await see('From Open Food Facts');
	await pause();

	expect(sent.filter((url) => !/\?\/search(Off)?$/.test(url))).toEqual([]);
	expect(searches()).toBe(1);
	expect(new URL(page.url()).pathname).toBe(path);
	expect(db.select().from(table).all()).toEqual([]);
});
