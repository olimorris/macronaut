import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import {
	ann,
	db,
	eatOften,
	open,
	page,
	press,
	see,
	site,
	startApp,
	text,
	use
} from '#lib/offline/testing.ts';
import { recipes, savedMeals } from '#lib/server/db/schema.ts';

/**
 * Searching Open Food Facts, with a press and without one, from each search box that offers it.
 */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

// The app runs on its own, so Open Food Facts is replaced as it starts. It only has one houmous, and
// some words make it fail. Each request moves the clock on, so that the limit of 10 searches a minute
// isn't reached by the tests together.
const HOUMOUS = {
	code: '5012345678900',
	product_name: 'Houmous',
	brands: "Sainsbury's",
	nutrition_data_per: '100g',
	nutriments: { 'energy-kcal_100g': 300 }
};
const STAND_IN = `const now = performance.now.bind(performance);
let later = 0;
performance.now = () => now() + later;
globalThis.fetch = async (address) => {
	later += 61000;
	const words = new URL(address).searchParams.get('search_terms');
	if (words.includes('toomany')) return new Response('', { status: 429 });
	if (words.includes('broken')) return new Response('{}', { status: 503 });
	return Response.json({
		products: words.includes('houmous') ? [${JSON.stringify(HOUMOUS)}] : []
	});
}`;
vi.stubEnv('NODE_OPTIONS', `--import data:text/javascript,${encodeURIComponent(STAND_IN)}`);
afterAll(() => {
	vi.unstubAllEnvs();
});
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const NONE = 'No foods in Macronaut match';
const NOWHERE = 'No foods match';
const SEARCHING = 'Searching Open Food Facts…';
const ADVICE = 'add it yourself';
/** Macronaut has houmous of its own, and no shop's. */
const SHOPS = "sainsbury's houmous";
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
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Long enough for anything that was going to be sent, the second's wait included. */
const pause = () => sleep(1600);
/** Puts other words in the box, in place of what's there. */
const retype = async (words: string) => {
	await page.click('.search input', { count: 3 });
	await page.keyboard.press('Backspace');
	await type(words);
};
const has = async (words: string) => (await text()).includes(words);
const wide = () => page.setViewport({ width: 1280, height: 800 });

test.each([
	['Add food', '/add?meal=lunch', null],
	['Today', '/', null],
	['the saved meal editor', '/meals/new', 'Add a food'],
	['the recipe editor', '/recipes/new', 'Add an ingredient']
])('Open Food Facts is searched without a press on %s', async (_, path, add) => {
	if (path === '/') await wide();
	await open(path);
	if (add) await press(`::-p-aria([name="${add}"][role="button"])`);
	await type(SHOPS);
	await see('From Open Food Facts');
	await see('Open Database License');
	await pause();
	expect(searches()).toBe(1);
});

test('nothing is sent while the words are still changing, or before Macronaut answers', async () => {
	await open('/add?meal=lunch');
	const box = await page.waitForSelector('.search input');
	// Longer than the second altogether, with less than it between the letters.
	await box!.type(SHOPS, { delay: 300 });
	expect(searches()).toBe(0);
	await see('From Open Food Facts');
	expect(searches()).toBe(1);

	const held = site.hold('/add?/search');
	await retype('zzqx');
	await held.answered;
	await pause();
	expect(searches()).toBe(1);
	held.release();
	await see(`${NOWHERE} "zzqx"`);
	expect(searches()).toBe(2);
});

test('nothing is sent for short words, or when Macronaut has matches', async () => {
	eatOften(ann, 'Porridge');
	await open('/add?meal=lunch');
	await type(' zq ');
	await see(NONE);
	await see(SUGGESTION);
	await pause();

	await retype('porridge');
	await see('Porridge');
	await gone(NONE);
	await pause();
	expect(searches()).toBe(0);
});

test("nothing is sent when Macronaut's own search fails", async () => {
	await open('/add?meal=lunch');
	await page.evaluate(() => {
		const real = window.fetch;
		window.fetch = (input, init) =>
			String(input instanceof Request ? input.url : input).endsWith('?/search')
				? Promise.resolve(new Response('', { status: 500 }))
				: real(input, init);
	});
	await type(SHOPS);
	await see("Search didn't work.");
	await pause();
	expect(searches()).toBe(0);
});

test('it says it is searching until Open Food Facts answers, then says once that neither has it', async () => {
	await open('/add?meal=lunch');
	const held = site.hold('/add?/searchOff');
	await type('zzqx');
	// During the wait, before anything is sent.
	await see(SEARCHING);
	expect(searches()).toBe(0);
	expect(await has('match "zzqx"')).toBe(false);
	await held.answered;
	expect(await has(SEARCHING)).toBe(true);
	expect(await has('match "zzqx"')).toBe(false);
	expect(
		await page.$$eval('[role="status"]', (all) => all.map((one) => one.textContent!.trim()))
	).toContain(SEARCHING);

	held.release();
	await see(`${NOWHERE} "zzqx"`);
	await see(ADVICE);
	expect(await has(NONE)).toBe(false);
	expect(await has('Open Food Facts has nothing')).toBe(false);
	expect(await has(SEARCHING)).toBe(false);
	for (const name of ['Type in calories', 'Create a food']) expect(await has(name)).toBe(true);
});

test('the same words are sent once, however you come back to them', async () => {
	await open('/add?meal=lunch');
	await type('zzqx');
	await see(`${NOWHERE} "zzqx"`);
	await retype(SHOPS);
	await see('From Open Food Facts');

	await retype('zzqx');
	await see(`${NOWHERE} "zzqx"`);
	await enter();
	await press('::-p-aria([name="Create a food"][role="button"])');
	await gone(NOWHERE);
	await press('::-p-aria([name="Back"][role="button"])');
	await see(`${NOWHERE} "zzqx"`);
	await pause();
	expect(searches()).toBe(2);
});

test.each([
	['toomany', 'Too many requests to Open Food Facts.'],
	['broken', "Open Food Facts isn't answering."]
])('a failed search for %s says why, and waits for a press', async (words, why) => {
	await open('/add?meal=lunch');
	await type(words);
	await see(why);
	expect(await has('Search Open Food Facts')).toBe(true);
	expect(await has(`match "${words}"`)).toBe(false);

	await retype('zz');
	await see(NONE);
	await retype(words);
	await see(why);
	await pause();
	expect(searches()).toBe(1);

	await enter();
	await vi.waitFor(() => expect(searches()).toBe(2), SOON);
	await see(why);
	await press('::-p-aria([name="Search Open Food Facts"][role="button"])');
	await vi.waitFor(() => expect(searches()).toBe(3), SOON);
});

// The keydown an input method sends for the Enter that finishes a word. Puppeteer has no input method.
test.each([
	['while composing', { isComposing: true }],
	['after composing, as Safari does', { isComposing: false, keyCode: 229 }]
])('an Enter that finishes a word %s does not search', async (_, composing) => {
	await open('/add?meal=lunch');
	// Macronaut has matches, so nothing is sent without a press.
	await type('houmous');
	await see('Search Open Food Facts');
	await page.$eval(
		'.search input',
		(input, composing) => {
			const init = { key: 'Enter', bubbles: true, cancelable: true, ...composing };
			input.dispatchEvent(new KeyboardEvent('keydown', init));
		},
		composing
	);
	await pause();
	expect(searches()).toBe(0);

	await enter();
	await see('From Open Food Facts');
	expect(searches()).toBe(1);
});

test('holding Enter after a failed search tries once, and pressing again tries again', async () => {
	await open('/add?meal=lunch');
	await type('broken');
	const why = "Open Food Facts isn't answering.";
	await see(why);
	expect(searches()).toBe(1);

	const answered = page.waitForResponse((response) => response.url().endsWith('?/searchOff'));
	await page.keyboard.down('Enter');
	await answered;
	await see(why);
	// A key that is already down repeats.
	for (let repeat = 0; repeat < 3; repeat++) {
		await page.keyboard.down('Enter');
		await sleep(200);
	}
	await page.keyboard.up('Enter');
	expect(searches()).toBe(2);

	await enter();
	await vi.waitFor(() => expect(searches()).toBe(3), SOON);
});

test('Enter during the wait searches at once, and only once', async () => {
	await open('/add?meal=lunch');
	await page.focus('.search input');
	await enter();
	expect(await page.$eval('.search input', (input) => input.getAttribute('enterkeyhint'))).toBe(
		'search'
	);
	const held = site.hold('/add?/searchOff');
	await type(SHOPS);
	await see(SEARCHING);
	expect(searches()).toBe(0);
	await enter();
	await held.answered;
	await enter();
	await pause();
	held.release();
	await see('From Open Food Facts');
	await gone(SUGGESTION);
	await see(ADVICE);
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
	await see(`${NOWHERE} "zzqx"`);
	expect(await has(SUGGESTION)).toBe(false);
	await pause();
	expect(searches()).toBe(1);
});

test('without a connection, nothing is sent and Open Food Facts is not suggested', async () => {
	await wide();
	await open('/');
	await type('zz');
	await see(SUGGESTION);

	// The server too, as the service worker's requests aren't cut off with the page's.
	await site.set('stopped');
	await page.setOfflineMode(true);
	await gone(SUGGESTION);
	await type('qx');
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
