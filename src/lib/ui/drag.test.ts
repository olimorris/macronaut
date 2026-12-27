/** Dragging foods between meals, in real Chrome with a real mouse and real touches. */
import type { CDPSession } from 'puppeteer-core';
import { describe, expect, test, vi } from 'vitest';
import {
	ago,
	ann,
	db,
	onServer,
	open,
	page,
	press,
	see,
	site,
	startApp,
	text,
	today,
	use
} from '#lib/offline/testing.ts';
import { addLogEntry } from '#lib/server/log/entries.ts';
import type { Meal } from './meals.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

function food(name: string, meal: Meal = 'breakfast', day = today) {
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId: ann,
		day,
		meal,
		addedBy: 'person',
		isEstimate: false,
		name,
		calories: 100
	});
}

const mealOf = (name: string, day = today) =>
	onServer(ann, day).find((entry) => entry.name === name)?.meal;
const movedTo = (name: string, meal: Meal, day = today) =>
	vi.waitFor(() => expect(mealOf(name, day)).toBe(meal), { timeout: 10_000, interval: 50 });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const path = () => new URL(page.url()).pathname;

interface Point {
	x: number;
	y: number;
}

/** The middle of the part of an element that shows, of whichever copy of the meals is on screen. */
async function middle(selector: string, words = ''): Promise<Point> {
	const at = await page.evaluate(
		(selector, words) => {
			for (const element of document.querySelectorAll(selector)) {
				const { x, y, width, height } = element.getBoundingClientRect();
				if (width && height && element.textContent!.includes(words)) {
					return { x: x + width / 2, y: y + height / 2 };
				}
			}
		},
		selector,
		words
	);
	if (!at) throw new Error(`Nothing showing for ${selector} ${words}`);
	return at;
}

/** A food where it's listed: a line on a phone, a row on a wide screen. */
const row = (name: string) => middle('a.food, tr.row', name);
const meal = (name: Meal) => middle(`[data-meal="${name}"]`);
/** Which meal a food shows in, on the page. */
const shownIn = (name: string) =>
	page.evaluate((name) => {
		const found = [...document.querySelectorAll('a.food, tr.row')].find(
			(element) => element.textContent!.includes(name) && element.closest('[data-meal]')
		);
		return found?.closest<HTMLElement>('[data-meal]')!.dataset.meal;
	}, name);

/** Drops it on a meal. The meals on the way make room for it, so the one it's going to can move. */
async function mouseDrag(from: Point, to: Meal) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	for (let look = 0; look < 2; look++) {
		const { x, y } = await meal(to);
		await page.mouse.move(x, y, { steps: 8 });
		await wait(50);
	}
	await page.mouse.up();
}

/** Puts a finger down, holds it until it picks up, and drags. It stays down. */
async function hold(from: Point, to: Point) {
	const finger = await page.touchscreen.touchStart(from.x, from.y);
	await wait(500);
	for (let step = 1; step <= 8; step++) {
		await finger.move(from.x + ((to.x - from.x) * step) / 8, from.y + ((to.y - from.y) * step) / 8);
	}
	return finger;
}

async function touchDrag(from: Point, to: Point) {
	await (await hold(from, to)).end();
}

/** Waits for something to have scrolled as far down as it goes. */
const scrolledToEnd = (selector: string) =>
	vi.waitFor(
		async () => {
			const left = await page.$eval(
				selector,
				(element) => element.scrollHeight - element.clientHeight - element.scrollTop
			);
			expect(left).toBeLessThan(1);
		},
		{ timeout: 20_000, interval: 50 }
	);

describe('with a mouse on the desktop layout', () => {
	/** Signs in, which the tests' helpers can only do on a phone, then widens the window. */
	async function desktop(path = '/') {
		await use();
		await page.setViewport({ width: 1280, height: 900 });
		await open(path);
	}

	test('drags a food to each other meal, and it stays there', async () => {
		food('Toast');
		food('Soup', 'lunch');
		await desktop();

		for (const to of ['lunch', 'dinner', 'snacks'] as const) {
			await mouseDrag(await row('Toast'), to);
			await movedTo('Toast', to);
			await see(`Moved Toast to ${to}`);
			await vi.waitFor(async () => expect(await shownIn('Toast')).toBe(to));
		}
		await open();
		expect(await shownIn('Toast')).toBe('snacks');
		expect(path()).toBe('/');
	});

	test('drags a food on a past day', async () => {
		food('Toast', 'breakfast', ago(3));
		await desktop(`/?day=${ago(3)}`);

		await mouseDrag(await row('Toast'), 'dinner');

		await movedTo('Toast', 'dinner', ago(3));
	});

	test('marks the food and the meal, and leaves it alone if dropped where it was', async () => {
		food('Toast');
		await desktop();
		const from = await row('Toast');
		const lunch = await meal('lunch');

		for (const scheme of ['light', 'dark']) {
			await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
			await page.mouse.move(from.x, from.y);
			await page.mouse.down();
			await page.mouse.move(lunch.x, lunch.y, { steps: 8 });

			const marks = await page.$$eval('.wide-only .moving, .landing', (marked) =>
				marked.map((element) => {
					const { opacity, boxShadow } = getComputedStyle(element);
					return [element.tagName, opacity, boxShadow];
				})
			);
			expect(marks).toEqual([
				['TR', '0.45', 'none'],
				['SECTION', '1', expect.stringContaining('0px 0px 0px 3px')]
			]);
			expect(await text()).toContain('Move to lunch');
			expect(await page.$eval('.carried', (one) => one.textContent)).toMatch(/Toast.*100/s);

			// Back to its own meal, and then outside every meal.
			await page.mouse.move(from.x, from.y, { steps: 8 });
			expect(await page.$('.landing')).toBeNull();
			await page.mouse.move(5, 5, { steps: 8 });
			await page.mouse.up();
		}

		expect(await page.$('.moving')).toBeNull();
		expect(site.requests.filter((request) => request.includes('move'))).toEqual([]);
		expect(path()).toBe('/');
	});

	test('changes the totals before the server answers, and undo moves it back', async () => {
		food('Toast');
		food('Soup', 'lunch');
		await desktop();
		const held = site.hold('/?/move');

		await mouseDrag(await row('Toast'), 'lunch');
		await held.answered;

		expect(await shownIn('Toast')).toBe('lunch');
		const titles = await page.$$eval('[data-meal] .head', (all) =>
			all.map((element) => element.textContent!.replace(/\s+/g, ' ').trim())
		);
		expect(titles).toEqual(['Breakfast', 'Lunch 200 kcal', 'Dinner', 'Snacks']);
		expect((await text()).replace(/\s+/g, ' ')).toContain('200 kcal eaten');
		// At the end, though it was added first.
		const names = await page.$$eval('[data-meal="lunch"] tbody th', (all) =>
			all.map((element) => element.textContent!.trim())
		);
		expect(names).toEqual(['Soup', 'Toast']);
		held.release();

		await page.locator('button.undo').click();

		await movedTo('Toast', 'breakfast');
		await vi.waitFor(async () => expect(await shownIn('Toast')).toBe('breakfast'));
		expect(onServer(ann)).toHaveLength(2);
	});

	test('undoing puts it back between the foods it was between, on another device too', async () => {
		for (const name of ['Toast', 'Eggs', 'Jam']) food(name);
		await desktop();
		const names = () =>
			page.$$eval('[data-meal="breakfast"] tbody th', (all) =>
				all.map((element) => element.textContent!.trim())
			);

		// Undone after the day has been loaded again. Waiting for the network to go idle can hang, on
		// Chrome's own check for a new service worker.
		const loadedAgain = page.waitForResponse((answer) => answer.url().includes('__data.json'));
		await mouseDrag(await row('Eggs'), 'dinner');
		await movedTo('Eggs', 'dinner');
		await (await loadedAgain).text();
		await wait(200);
		expect(await names()).toEqual(['Toast', 'Jam']);
		await page.locator('button.undo').click();

		await vi.waitFor(async () => expect(await names()).toEqual(['Toast', 'Eggs', 'Jam']));
		await movedTo('Eggs', 'breakfast');
		await open();
		expect(await names()).toEqual(['Toast', 'Eggs', 'Jam']);
	});

	test('Escape puts the food down where it was, and opens nothing', async () => {
		food('Toast');
		await desktop();
		const [from, lunch] = [await row('Toast'), await meal('lunch')];
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(lunch.x, lunch.y, { steps: 8 });
		await page.waitForSelector('.landing');

		await page.keyboard.press('Escape');
		expect(await page.$('.landing, .carried, .moving')).toBeNull();
		await page.mouse.up();

		expect(mealOf('Toast')).toBe('breakfast');
		expect(path()).toBe('/');
	});

	test('puts the food back, and says why, if the server refuses', async () => {
		food('Toast');
		await desktop();
		db.$client.prepare('delete from log_entries').run();

		await mouseDrag(await row('Toast'), 'lunch');

		await see("Couldn't move Toast. That food isn't in your log any more.");
	});

	test("puts the food back if the server can't be reached, and then can't drag it", async () => {
		food('Toast');
		await desktop();
		await site.set('stopped');

		await mouseDrag(await row('Toast'), 'lunch');

		await see("Couldn't move Toast. Check your connection, then try again.");
		expect(await shownIn('Toast')).toBe('breakfast');
		site.requests = [];
		await mouseDrag(await row('Toast'), 'lunch');
		await see('Moving this needs a connection');
		expect(await shownIn('Toast')).toBe('breakfast');
		expect(site.requests.join()).not.toContain('move');
		expect(path()).toBe('/');
		expect(mealOf('Toast')).toBe('breakfast');
	});
});

describe('by touch on a phone', () => {
	test('holds and drags onto a folded meal, which stays folded, and an empty one', async () => {
		food('Toast');
		food('Soup', 'lunch');
		await use();

		await press('[data-meal="lunch"] .fold');
		// Lunch starts under the bottom bar.
		await page.$eval('.meals [data-meal="lunch"]', (lunch) =>
			lunch.scrollIntoView({ block: 'center' })
		);
		await touchDrag(await row('Toast'), await meal('lunch'));
		await movedTo('Toast', 'lunch');
		await see('Moved Toast to lunch');
		expect(path()).toBe('/');
		expect(await page.$eval('[data-meal="lunch"] .brief', (one) => one.textContent)).toBe(
			'Soup, Toast'
		);

		await press('[data-meal="lunch"] .fold');
		// Dinner starts under the bottom bar.
		await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
		const scrolled = await page.evaluate(() => scrollY);
		const finger = await hold(await row('Toast'), await meal('dinner'));
		// A held food moves, and the page under it doesn't.
		expect(await page.evaluate(() => scrollY)).toBe(scrolled);
		await finger.end();
		await movedTo('Toast', 'dinner');
		expect(path()).toBe('/');
	});

	test('scrolls on a swipe over a food, and opens it on a tap', async () => {
		for (let count = 1; count <= 12; count++) food(`Food ${count}`);
		await use();
		const from = await row('Food 3');

		const finger = await page.touchscreen.touchStart(from.x, from.y);
		for (let step = 1; step <= 10; step++) await finger.move(from.x, from.y - step * 20);
		await finger.end();

		await vi.waitFor(async () => expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50));
		expect(await page.$('.moving')).toBeNull();
		expect(onServer(ann).every((entry) => entry.meal === 'breakfast')).toBe(true);

		// The swipe flings the page, so Food 7 is only measured once it has held still for a while.
		let scrolled = NaN;
		let since = 0;
		await vi.waitFor(
			async () => {
				const at = await page.evaluate(() => scrollY);
				if (at !== scrolled) [scrolled, since] = [at, Date.now()];
				expect(Date.now() - since).toBeGreaterThanOrEqual(500);
			},
			{ timeout: 20_000, interval: 50 }
		);
		const food7 = await row('Food 7');
		await page.touchscreen.tap(food7.x, food7.y);
		await vi.waitFor(() => expect(path()).toMatch(/^\/today\/entry\//), { timeout: 10_000 });
	});

	test('scrolls when held near the bottom, to reach a meal out of view', async () => {
		for (let count = 1; count <= 14; count++) food(`Food ${count}`);
		await use();
		const from = await row('Food 1');

		const finger = await hold(from, { x: from.x, y: 830 });
		// To the end, so that Snacks stays where it's measured.
		await scrolledToEnd('html');
		const snacks = await meal('snacks');
		await finger.move(snacks.x, snacks.y);
		await finger.end();

		await movedTo('Food 1', 'snacks');
	});
});

describe('on a folding phone', () => {
	let cdp: CDPSession;

	async function fold(width: number, height: number, right: number) {
		await page.setViewport({ width, height, isMobile: true, hasTouch: true });
		cdp = await page.createCDPSession();
		await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: right ? { right } : {} });
	}

	test.each([
		['column', 466, 678, 84],
		['split', 951, 669, 84],
		['upright', 669, 867, 0]
	])('drags in the %s layout', async (layout, width, height, right) => {
		food('Toast');
		await use();
		await fold(width, height, right);
		await open();
		expect(await page.evaluate(() => document.documentElement.dataset.layout)).toBe(layout);
		const from = await row('Toast');
		await page.evaluate(() => {
			const lunch = document.querySelector('.meals [data-meal="lunch"]')!;
			lunch.scrollIntoView({ block: 'nearest' });
		});

		await touchDrag(from, await meal('lunch'));

		await movedTo('Toast', 'lunch');
		expect(path()).toBe('/');
	});

	test('scrolls the meals by themselves in the split layout', async () => {
		for (let count = 1; count <= 25; count++) food(`Food ${count}`);
		await use();
		await fold(951, 669, 84);
		await open();
		const from = await row('Food 1');

		const finger = await hold(from, { x: from.x, y: 660 });
		await scrolledToEnd('.meals');
		expect(await page.evaluate(() => scrollY)).toBe(0);
		const snacks = await meal('snacks');
		await finger.move(snacks.x, snacks.y);
		await finger.end();

		await movedTo('Food 1', 'snacks');
	});
});
