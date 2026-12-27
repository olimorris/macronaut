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
const row = (name: string) => middle('a.line, tbody tr', name);
const meal = (name: Meal) => middle(`[data-meal="${name}"]`);
/** Which meal a food shows in, on the page. */
const shownIn = (name: string) =>
	page.evaluate((name) => {
		const found = [...document.querySelectorAll('a.line, tbody tr')].find(
			(element) => element.textContent!.includes(name) && element.closest('[data-meal]')
		);
		return found?.closest<HTMLElement>('[data-meal]')!.dataset.meal;
	}, name);

async function mouseDrag(from: Point, to: Point) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 8 });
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

/** Opens a folded meal on an ordinary phone. */
async function unfold(name: Meal) {
	const summary = await middle(`details[data-meal="${name}"] summary`);
	await page.touchscreen.tap(summary.x, summary.y);
	await page.waitForSelector(`details[data-meal="${name}"][open]`);
}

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
			await mouseDrag(await row('Toast'), await meal(to));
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

		await mouseDrag(await row('Toast'), await meal('dinner'));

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

			const marks = await page.$$eval('.wide-only .moving, .wide-only .landing', (marked) =>
				marked.map((element) => [element.tagName, getComputedStyle(element).outlineStyle])
			);
			expect(marks).toEqual([
				['TR', 'dashed'],
				['SECTION', 'solid']
			]);
			expect(await text()).toContain('Toast to lunch');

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

		await mouseDrag(await row('Toast'), await meal('lunch'));
		await held.answered;

		expect(await shownIn('Toast')).toBe('lunch');
		const titles = await page.$$eval('.tables section .title', (all) =>
			all.map((element) => element.textContent!.replace(/\s+/g, ' ').trim())
		);
		expect(titles).toEqual(['Breakfast', 'Lunch 200 kcal', 'Dinner', 'Snacks']);
		expect((await text()).replace(/\s+/g, ' ')).toContain('200 kcal eaten');
		// In the order they were added.
		const names = await page.$$eval('[data-meal="lunch"] tbody th', (all) =>
			all.map((element) => element.textContent!.trim())
		);
		expect(names).toEqual(['Toast', 'Soup']);
		held.release();

		await page.locator('button.undo').click();

		await movedTo('Toast', 'breakfast');
		await vi.waitFor(async () => expect(await shownIn('Toast')).toBe('breakfast'));
		expect(onServer(ann)).toHaveLength(2);
	});

	test('puts the food back, and says why, if the server refuses', async () => {
		food('Toast');
		await desktop();
		db.$client.prepare('delete from log_entries').run();

		await mouseDrag(await row('Toast'), await meal('lunch'));

		await see("Couldn't move Toast. That food isn't in your log any more.");
	});

	test("puts the food back if the server can't be reached, and then can't drag it", async () => {
		food('Toast');
		await desktop();
		await site.set('stopped');

		await mouseDrag(await row('Toast'), await meal('lunch'));

		await see("Couldn't move Toast. Check your connection, then try again.");
		expect(await shownIn('Toast')).toBe('breakfast');
		expect(await page.$('[data-draggable]')).toBeNull();
		expect(await text()).toContain('Toast');
		expect(mealOf('Toast')).toBe('breakfast');
	});
});

describe('by touch on a phone', () => {
	test('holds and drags onto a folded meal and an empty one', async () => {
		food('Toast');
		food('Soup', 'lunch');
		await use();
		await unfold('breakfast');

		// Lunch starts under the bottom bar.
		await page.$eval('.meals [data-meal="lunch"]', (lunch) =>
			lunch.scrollIntoView({ block: 'center' })
		);
		await touchDrag(await row('Toast'), await meal('lunch'));
		await movedTo('Toast', 'lunch');
		await see('Moved Toast to lunch');
		expect(path()).toBe('/');

		await unfold('lunch');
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
		await unfold('breakfast');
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
		await unfold('breakfast');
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
