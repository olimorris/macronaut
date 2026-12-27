import type { CDPSession } from 'puppeteer-core';
import { expect, test, vi } from 'vitest';
import { ann, eatOften, open, page, press, see, site, startApp, use } from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
startApp();

/** The page of each layout, and its safe areas, from the mockups. */
const LAYOUTS = {
	phone: { width: 390, height: 844, top: 47, bottom: 34 },
	closed: { width: 466, height: 678, right: 84 },
	open: { width: 951, height: 669, right: 84 },
	upright: { width: 669, height: 869, top: 47, bottom: 34 },
	desktop: { width: 1280, height: 800 }
};
type Layout = keyof typeof LAYOUTS;
const NAVIGATION: Record<Layout, string> = {
	phone: '.bottom-bar',
	closed: '.side-column',
	open: '.side-column',
	upright: '.bottom-bar',
	desktop: '.sidebar'
};

/** Folds or unfolds the phone. Not every page has the bottom bar, so some can't wait for it. */
async function fold(session: CDPSession, layout: Layout, wait = true) {
	const { width, height, ...insets } = LAYOUTS[layout];
	// Changing whether it's a phone would load the page again.
	await page.setViewport({ width, height, isMobile: true, hasTouch: true });
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
	if (wait) await page.waitForSelector(NAVIGATION[layout], { visible: true });
}

/** Where each one that shows is on the screen. */
const boxes = (selector: string) =>
	page.$$eval(selector, (all) =>
		all
			.filter((element) => element.checkVisibility())
			.map((element) => {
				const { top, right, bottom, left, width, height } = element.getBoundingClientRect();
				return { top, right, bottom, left, width, height };
			})
	);

test('each layout has its own navigation, clear of the clock and easy to tap', async () => {
	await use();
	const session = await page.createCDPSession();
	for (const layout of Object.keys(LAYOUTS) as Layout[]) {
		await fold(session, layout);
		const shown = [];
		for (const place of ['.bottom-bar', '.side-column', '.sidebar']) {
			if ((await boxes(place)).length) shown.push(place);
		}
		expect(shown, layout).toEqual([NAVIGATION[layout]]);

		const strip = NAVIGATION[layout] === '.side-column';
		const links = await boxes(`${NAVIGATION[layout]} a`);
		for (const { top, width, height } of links) {
			expect(Math.min(width, height), layout).toBeGreaterThanOrEqual(44);
			if (strip) expect(top, layout).toBeGreaterThanOrEqual(182);
		}
		// Settings is beside the date only where the navigation has no room for it.
		expect(await boxes('header a[aria-label="Settings"]'), layout).toHaveLength(strip ? 1 : 0);
	}
});

test('a message sits above the bottom bar, and clear of the side strip', async () => {
	eatOften(ann, 'Flat white');
	await use();
	await open('/add?meal=breakfast');
	await press('button[aria-label="Add Flat white"]');
	await see('Added Flat white to breakfast');
	await press('header a[aria-label="Close"]');
	await page.waitForSelector('.bottom-bar');
	// Has the focus, so that it stays.
	await page.focus('.message .undo');

	const session = await page.createCDPSession();
	for (const layout of ['phone', 'upright', 'closed', 'open'] as const) {
		await fold(session, layout);
		const [message] = await boxes('.message');
		if (NAVIGATION[layout] === '.bottom-bar') {
			// The round button stands higher than the bar it's in.
			const [button] = await boxes('.bottom-bar .prominent .icon');
			expect(message.bottom, layout).toBeLessThanOrEqual(button.top);
		} else {
			const [strip] = await boxes('.side-column');
			expect(message.right, layout).toBeLessThanOrEqual(strip.left);
		}
		if (layout === 'open') expect(message.left).toBeGreaterThanOrEqual(951 / 2);
	}
});

test('Scan is crossed out and goes nowhere without a connection', async () => {
	await use();
	await site.set('stopped');
	await page.evaluate(() => dispatchEvent(new Event('offline')));
	await see("You're offline");

	const session = await page.createCDPSession();
	for (const layout of ['phone', 'closed'] as const) {
		await fold(session, layout);
		await page.click(`${NAVIGATION[layout]} .scan`);
		expect(new URL(page.url()).pathname, layout).toBe('/');
		const named = await page.$('::-p-aria([name="Scan, needs a connection"][role="link"])');
		expect(named, layout).not.toBeNull();
	}
});

test('folding keeps what was typed, on Add food and on Settings', async () => {
	await use();
	const session = await page.createCDPSession();
	for (const [path, field] of [
		['/add', '.search input'],
		['/settings', 'input[name="calories"]']
	]) {
		await open(path);
		await page.type(field, '123');
		for (const layout of ['closed', 'open', 'upright', 'desktop', 'phone'] as const) {
			await fold(session, layout, NAVIGATION[layout] !== '.bottom-bar');
			expect(await page.$eval(field, (input) => (input as HTMLInputElement).value)).toBe('123');
		}
	}
});

test('folding keeps the amount panel open, with the amount that was typed', async () => {
	eatOften(ann, 'Flat white');
	await use();
	const session = await page.createCDPSession();
	await open('/add?meal=breakfast');
	await press('main li button.words');
	const field = 'dialog[open] .stepper input';
	await page.waitForSelector(field);
	await page.type(field, '5');
	const typed = () => page.$eval(field, (input) => (input as HTMLInputElement).value);
	const before = await typed();
	expect(before).toContain('5');
	for (const layout of ['closed', 'open', 'upright', 'desktop', 'phone'] as const) {
		await fold(session, layout, false);
		expect(await typed(), layout).toBe(before);
	}
});
