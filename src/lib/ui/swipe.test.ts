/** Swiping a food to delete it, in real Chrome with real touches. */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
	ann,
	onServer,
	open,
	page,
	press,
	see,
	site,
	startApp,
	text,
	use
} from '#lib/offline/testing.ts';
import {
	button,
	food,
	listed,
	path,
	removals,
	row,
	seeClosed,
	seeListed,
	seeOpen,
	slide,
	soon,
	stored,
	swipe,
	tapDelete,
	total,
	wait
} from './testing/swipe.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

describe('swiping', () => {
	beforeEach(() => {
		for (const name of ['Toast', 'Eggs', 'Jam']) food(name);
	});

	test('shows a Delete button that is easy to see and tap, and deletes nothing by itself', async () => {
		await use();
		await swipe('Eggs', -70);
		await seeOpen();

		for (const scheme of ['light', 'dark']) {
			await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
			const seen = await page.$eval('[data-delete]', (button) => {
				const light = (colour: string) => {
					const [r, g, b] = colour
						.match(/[\d.]+/g)!
						.slice(0, 3)
						.map((part) => Number(part) / 255)
						.map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
					return 0.2126 * r + 0.7152 * g + 0.0722 * b;
				};
				const { color, backgroundColor } = getComputedStyle(button);
				const [dark, bright] = [light(color), light(backgroundColor)].sort((a, b) => a - b);
				const { width, height, left, top } = button.getBoundingClientRect();
				const onTop = document.elementFromPoint(left + width / 2, top + height / 2);
				return {
					contrast: (bright + 0.05) / (dark + 0.05),
					size: Math.min(width, height),
					words: button.textContent!.trim(),
					bin: button.querySelector('svg') !== null,
					shows: button.contains(onTop)
				};
			});
			expect(seen).toMatchObject({ words: 'Delete', bin: true, shows: true });
			expect(seen.contrast).toBeGreaterThanOrEqual(4.5);
			expect(seen.size).toBeGreaterThanOrEqual(44);
		}
		expect(await listed()).toEqual(['Toast', 'Eggs', 'Jam']);
		expect(removals()).toEqual([]);
		expect(path()).toBe('/');
	});

	test('tapping Delete takes it out before the server answers, and Undo puts the same one back', async () => {
		await use();
		const before = onServer(ann);
		const held = site.hold('/?/remove');
		await swipe('Eggs', -70);
		await tapDelete();
		await held.answered;

		await see('Deleted Eggs');
		expect(await listed()).toEqual(['Toast', 'Jam']);
		expect(await total()).toBe('200');
		expect((await text()).replace(/\s+/g, ' ')).toContain('200 kcal eaten');
		held.release();
		await soon(() => expect(stored()).toEqual(['Toast', 'Jam']));

		await press('button.undo');
		await seeListed('Toast', 'Eggs', 'Jam');
		// `place` is only how the list keeps its order.
		const unplaced = (entries: typeof before) => entries.map((one) => ({ ...one, place: null }));
		expect(unplaced(onServer(ann))).toEqual(unplaced(before));
		await soon(async () => expect(await text()).not.toContain('Deleted Eggs'));
		await open();
		expect(await listed()).toEqual(['Toast', 'Eggs', 'Jam']);
	});

	test('swiping on past the button deletes it, once the finger lets go', async () => {
		await use();
		const finger = await slide('Eggs', -240);
		expect(removals()).toEqual([]);
		await finger.end();

		await see('Deleted Eggs');
		await seeListed('Toast', 'Jam');
		await soon(() => expect(stored()).toEqual(['Toast', 'Jam']));
		expect(path()).toBe('/');
	});

	test('swiping back closes it, in the same touch or another', async () => {
		await use();
		// Far enough to delete it, and most of the way back.
		const finger = await slide('Eggs', -240);
		const { y } = await row('Eggs');
		for (const x of [200, 250, 300]) await finger.move(x, y);
		await finger.end();
		await seeClosed();

		await swipe('Eggs', -70);
		await seeOpen();
		await swipe('Eggs', 60, { from: -60 });
		await seeClosed();

		expect(await listed()).toEqual(['Toast', 'Eggs', 'Jam']);
		expect(removals()).toEqual([]);
		expect(path()).toBe('/');
	});

	test('a tap anywhere else closes it, and does nothing more', async () => {
		await use();
		for (const name of ['Eggs', 'Toast']) {
			await swipe('Eggs', -70);
			await seeOpen();
			const { left, y } = await row(name);
			await page.touchscreen.tap(Math.max(left, 0) + 40, y);
			await seeClosed();
			await wait(400);
			expect(path()).toBe('/');
		}
		expect(removals()).toEqual([]);

		const { left, y } = await row('Toast');
		await page.touchscreen.tap(left + 40, y);
		await soon(() => expect(path()).toMatch(/^\/today\/entry\//));
	});

	test('swiping another food closes the first, and can delete the other in one go', async () => {
		await use();
		await swipe('Eggs', -70);
		await seeOpen();
		await swipe('Jam', -230);

		await see('Deleted Jam');
		await seeListed('Toast', 'Eggs');
		await seeClosed();
	});

	test('up and down scrolls, a hold drags, and neither shows the button', async () => {
		for (let count = 1; count <= 12; count++) food(`Food ${count}`);
		await use();
		// The page coasts on after a finger lets go, and `scrollTo` doesn't stop it, which could carry
		// `Toast` off the screen. Resting before letting go leaves no momentum, and `scrollend` says the
		// page has stopped. `Food 3` is clear of the bottom bar, so the swipe is over a food.
		const stopped = page.evaluate(
			() => new Promise<void>((done) => addEventListener('scrollend', () => done(), { once: true }))
		);
		const scroller = await slide('Food 3', -30, { down: -200 });
		await wait(200);
		await scroller.end();
		await soon(async () => expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50));
		expect(await button()).toBeNull();

		await stopped;
		await page.evaluate(() => scrollTo(0, 0));
		const { right, y } = await row('Toast');
		const finger = await page.touchscreen.touchStart(right - 40, y);
		await wait(500);
		for (let step = 1; step <= 10; step++) await finger.move(right - 40 - step * 20, y);
		await page.waitForSelector('.carried');
		expect(await button()).toBeNull();
		await finger.end();

		expect(path()).toBe('/');
		expect(removals()).toEqual([]);
		expect(onServer(ann)).toHaveLength(15);
	});

	test('once it slides sideways, the page stays still', async () => {
		for (let count = 1; count <= 12; count++) food(`Food ${count}`);
		await use();
		await page.evaluate(() => scrollTo(0, 100));
		const finger = await slide('Food 3', -70);
		const { y } = await row('Food 3');
		for (let step = 1; step <= 10; step++) await finger.move(260, y - step * 15);
		expect(await page.evaluate(() => scrollY)).toBe(100);
		await finger.end();
		await seeOpen();
	});

	test("a touch from the edge of the screen is the phone's own", async () => {
		await use();
		const { right } = await row('Eggs');
		// The food reaches into the last 24px.
		expect(right).toBeGreaterThan(367);
		await swipe('Eggs', -240, { from: 367 - right });
		await wait(300);

		expect(await button()).toBeNull();
		expect(await listed()).toEqual(['Toast', 'Eggs', 'Jam']);
		expect(removals()).toEqual([]);
	});
});

test.each([
	['phone', 390, 844, 0],
	['column', 466, 678, 84],
	['split', 951, 669, 84],
	['upright', 669, 867, 0]
])(
	'deletes by a tap and by a long swipe in the %s layout',
	async (layout, width, height, right) => {
		for (const name of ['Toast', 'Eggs', 'Jam']) food(name);
		await use();
		await page.setViewport({ width, height, isMobile: true, hasTouch: true });
		const cdp = await page.createCDPSession();
		await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: right ? { right } : {} });
		await open();
		expect(await page.evaluate(() => document.documentElement.dataset.layout ?? 'phone')).toBe(
			layout
		);

		await swipe('Toast', -70);
		await tapDelete();
		await seeListed('Eggs', 'Jam');
		await swipe('Jam', -220);
		await seeListed('Eggs');

		await soon(() => expect(stored()).toEqual(['Eggs']));
		expect(path()).toBe('/');
	}
);
