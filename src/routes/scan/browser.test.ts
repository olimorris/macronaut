import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { createdFoods, offFixes, offFoods, offServings } from '#lib/server/db/schema.ts';
import {
	ago,
	ann,
	db,
	onServer,
	open,
	page,
	press,
	remove,
	see,
	site,
	startApp,
	text,
	use
} from '#lib/offline/testing.ts';
import { DOWN, NOBODY_HAS, pretendCamera, pretendOpenFoodFacts, show } from './testing.ts';

/** Scan in a real browser, with a pretend camera that the real barcode reader reads. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
const folder = mkdtempSync(join(tmpdir(), 'macronaut-scan-'));
pretendOpenFoodFacts(folder);
startApp();
afterAll(() => remove(folder));

const CRISPS = '5053990101573';
const JUICE = '5000157024671';
const MYSTERY = '4006381333931';
const SOON = { timeout: 20_000, interval: 50 };

beforeEach(() => {
	for (const table of [offFixes, offServings, offFoods, createdFoods]) db.delete(table).run();
	const food = { per: 'g', protein: 6, carbs: 50, fat: 30, askedAlcoholCaffeine: true } as const;
	const crisps = { ...food, barcode: CRISPS, brand: 'Pringles', name: 'Onion', calories: 500 };
	const juice = { ...food, per: 'ml', barcode: JUICE, brand: '', name: 'Juice', calories: 50 };
	const mystery = { ...food, barcode: MYSTERY, brand: '', name: 'Mystery', calories: null };
	const [{ id }] = db
		.insert(offFoods)
		.values([crisps, { ...juice, per: 'ml' as const }, mystery])
		.returning()
		.all();
	db.insert(offServings).values({ foodId: id, name: '1 serving', multiplier: 0.3 }).run();
});

/** The hidden "or more" is on its own line in `innerText`. */
const seeTotal = (words: string) =>
	vi.waitFor(async () => expect((await text()).replace(/\s+/g, ' ')).toContain(words), SOON);
const field = '.sheet input[inputmode="numeric"]';
const button = (name: string) => `.screen ::-p-aria([name="${name}"][role="button"])`;
const has = async (selector: string) => (await page.$(selector)) !== null;
const amount = () =>
	page
		.waitForSelector('.sheet .stepper input')
		.then((input) => input!.evaluate((input) => (input as HTMLInputElement).value));
const list = () =>
	page.$$eval('.sheet li .words', (all) => all.map((one) => (one as HTMLElement).innerText));
const lookUps = () => site.requests.filter((request) => request.includes('?/lookup')).length;

async function scan(barcode: string) {
	await show(page, barcode);
	await page.waitForSelector('.sheet .stepper');
}

async function add(meal: string) {
	await press(button(`Add to ${meal}`));
	await see('Point at the next barcode');
}

test('several packets in a row: each waits for Add, and the meal stays picked', async () => {
	await use();
	await pretendCamera(page);
	await open(`/scan?day=${ago(1)}&meal=lunch`);
	await see('Point at a barcode');
	expect(await has(field)).toBe(false);

	await scan(CRISPS);
	expect(await amount()).toBe('30');
	// The one in the panel is the only one.
	expect(await has('.camera select')).toBe(false);
	await press('.sheet input[value="snacks"]');
	expect(onServer(ann, ago(1))).toEqual([]);
	await add('snacks');
	expect(onServer(ann, ago(1))).toMatchObject([{ meal: 'snacks', amount: 30, calories: 150 }]);

	// The packet that's still there isn't read again, and the next one is without a tap.
	await scan(JUICE);
	expect(lookUps()).toBe(2);
	await add('snacks');
	await see('2 added to snacks');
	await see('200 kcal');
	expect(await list()).toEqual(['Juice\n100 ml, 50 kcal', 'Pringles Onion\n30 g, 150 kcal']);

	await show(page, null);
	await press(button('Undo Juice'));
	await see('1 added to snacks');
	expect(await list()).toEqual(['Pringles Onion\n30 g, 150 kcal']);
	expect(onServer(ann, ago(1))).toMatchObject([{ name: 'Pringles Onion' }]);
	expect(await text()).not.toContain('200 kcal');

	await press('.sheet a[href^="/?day="]');
	await vi.waitFor(() => expect(page.url()).toBe(`${site.origin}/?day=${ago(1)}`), SOON);
}, 90_000);

test('unknown calories are never 0, and foods for different meals say which', async () => {
	await use();
	await pretendCamera(page);
	await open('/scan?meal=lunch');
	await scan(MYSTERY);
	await see('Calories unknown');
	await add('lunch');
	expect(await list()).toEqual(['Mystery\n100 g, calories unknown']);
	expect(await text()).not.toMatch(/\b0\+? kcal/);

	await scan(CRISPS);
	await press('.sheet input[value="dinner"]');
	await add('dinner');
	await see('2 added\n');
	await seeTotal('150+ or more kcal');
	await see('+ means');
	expect(await list()).toEqual([
		'Pringles Onion\n30 g, 150 kcal, dinner',
		'Mystery\n100 g, calories unknown, lunch'
	]);
});

test('a barcode nobody has: scan again, type its calories, or create it', async () => {
	await use();
	await pretendCamera(page);
	await open('/scan?meal=dinner');
	await show(page, NOBODY_HAS);
	await see("We don't know this one");
	await see(NOBODY_HAS);
	await show(page, null);
	await press(button('Scan again'));
	await see('Point at a barcode');

	await show(page, NOBODY_HAS);
	await press(button('Type calories'));
	await page.type('.sheet input[inputmode="decimal"]', '120');
	await add('dinner');
	expect(await list()).toEqual(['Typed-in calories\n120 kcal']);
	expect(onServer(ann)).toMatchObject([{ calories: 120, meal: 'dinner' }]);

	// It isn't read again until it's been away.
	await show(page, null);
	await new Promise((done) => setTimeout(done, 2500));
	await show(page, NOBODY_HAS);
	await press(button('Create a food'));
	await page.waitForSelector('.food-form input[name="barcode"]');
	expect(
		await page.$eval(
			'.food-form input[name="barcode"]',
			(input) => (input as HTMLInputElement).value
		)
	).toBe(NOBODY_HAS);
	await page.type('.food-form input[name="name"]', 'Soup');
	await page.type('.food-form input[name="calories"]', '40');
	await press('.food-form ::-p-aria([name="Save food"][role="button"])');
	expect(await amount()).toBe('100');
	await add('dinner');
	expect(await list()).toEqual(['Soup\n100 g, 40 kcal', 'Typed-in calories\n120 kcal']);
});

test('typing is behind a button, and a lookup says when it is going and when it failed', async () => {
	await use();
	await pretendCamera(page);
	await open('/scan?meal=dinner');
	await press(button('Type the barcode'));
	await page.waitForSelector(field);
	expect(await page.$eval(field, (input) => input === document.activeElement)).toBe(true);

	await page.type(field, DOWN);
	const held = site.hold('/add?/lookup');
	await press(button('Look it up'));
	await held.answered;
	await see('Looking it up…');
	held.release();
	await see("Open Food Facts isn't answering");
	expect(await page.$eval(field, (input) => (input as HTMLInputElement).value)).toBe(DOWN);
	expect(await text()).not.toContain("We don't know this one");

	await press(button('Scan again'));
	await see('Point at a barcode');
	expect(await has(field)).toBe(false);
	await scan(CRISPS);
	await add('dinner');
	expect(await has(field)).toBe(false);
	await press(button('Type it'));
	await page.waitForSelector(field);
});

test('a blocked camera has the field open, and starts once it is allowed', async () => {
	await use();
	await pretendCamera(page, { refused: 'NotAllowedError', torch: true });
	await open('/scan?meal=dinner');
	await see('The camera is blocked');
	await see('Allow it for this site');
	expect(await has(field)).toBe(true);
	expect(await has(button('Torch'))).toBe(false);

	await page.type(field, CRISPS);
	await press(button('Look it up'));
	await page.waitForSelector('.sheet .stepper');
	await press(button('Back to scanning'));
	await see('The camera is blocked');

	await page.evaluate(() => window.pretend.allow());
	await see('Point at a barcode');
	expect(await has(field)).toBe(false);
});

test.each([
	['NotFoundError', 'There is no camera here'],
	['NotReadableError', "The camera didn't start"]
])('%s says "%s", and a barcode can be typed', async (refused, title) => {
	await use();
	await pretendCamera(page, { refused });
	await open('/scan');
	await see(title);
	expect(await has(field)).toBe(true);
	expect(await text()).not.toContain('blocked');
});

test('the torch button is there only for a camera with one, and says if it is on', async () => {
	await use();
	await pretendCamera(page);
	await open('/scan');
	await see('Point at a barcode');
	await show(page, CRISPS);
	await page.waitForSelector('.sheet .stepper');
	expect(await has(button('Torch'))).toBe(false);

	await pretendCamera(page, { torch: true });
	await open('/scan');
	for (const on of [true, false]) {
		await press(button('Torch'));
		await page.waitForSelector(`button[aria-label="Torch"][aria-pressed="${on}"]`);
		expect(await page.evaluate(() => window.pretend.lit)).toBe(on);
	}
});

test('folding with a result open keeps its amount and meal, and Add stays on screen', async () => {
	await use();
	await pretendCamera(page);
	await open('/scan?meal=lunch');
	await scan(CRISPS);
	await press('.sheet input[value="snacks"]');
	await press(button('More'));
	expect(await amount()).toBe('40');

	const session = await page.createCDPSession();
	for (const [layout, width, height, right] of [
		['column', 466, 678, 84],
		['split', 951, 669, 84],
		['column', 466, 678, 84]
	] as const) {
		await page.setViewport({ width, height, isMobile: true, hasTouch: true });
		await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { right } });
		await page.waitForSelector(`html[data-layout="${layout}"]`);
		expect(await amount(), layout).toBe('40');
		const submit = await page.waitForSelector(button('Add to snacks'));
		const box = await submit!.evaluate((element) => element.getBoundingClientRect().toJSON());
		expect(box.bottom, layout).toBeLessThanOrEqual(height);
		expect(box.right, layout).toBeLessThanOrEqual(width - right);
		// What's below the button is reached by scrolling, and the strip beside it stays.
		await page.$eval('.sheet .below a', (link) => link.scrollIntoView());
		const strip = await page.$eval('.side-column', (side) => side.getBoundingClientRect().top);
		expect(strip, layout).toBe(0);
		if (layout === 'split') {
			const [day, camera] = await page.$$eval('.split-day, .camera', (all) =>
				all.map((element) => element.getBoundingClientRect().toJSON())
			);
			expect(day.right).toBeLessThanOrEqual(width / 2);
			expect(camera.left).toBeGreaterThanOrEqual(width / 2);
		}
	}
	await add('snacks');
	expect(onServer(ann)).toMatchObject([{ amount: 40, meal: 'snacks' }]);
});

test('in the left half of an open phone, the camera and the sheet are beside the strip', async () => {
	await page.evaluateOnNewDocument(() =>
		Object.defineProperty(navigator, 'standalone', { value: true })
	);
	await use();
	await pretendCamera(page);
	await page.setViewport({ width: 469, height: 669, isMobile: true, hasTouch: true });
	const session = await page.createCDPSession();
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
	await open('/scan?meal=lunch');
	await page.waitForSelector('html[data-layout="column"][data-side="left"]');
	const across = (selector: string) =>
		page.$eval(selector, (element) => {
			const { left, right } = element.getBoundingClientRect();
			return [left, right];
		});

	await see('Point at a barcode');
	expect(await across('.side-column')).toEqual([0, 84]);
	expect(await across('.camera')).toEqual([84, 469]);

	await scan(CRISPS);
	expect(await across('.camera')).toEqual([84, 469]);
	expect(await across('.sheet')).toEqual([84, 469]);
	// What's below the sheet is reached by scrolling, and the strip stays.
	await page.$eval('.sheet .below a', (link) => link.scrollIntoView());
	expect(await page.$eval('.side-column', (side) => side.getBoundingClientRect().top)).toBe(0);
	expect(await across('.side-column')).toEqual([0, 84]);
});
