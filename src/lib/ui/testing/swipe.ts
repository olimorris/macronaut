/** For browser tests that swipe foods on Today. Call `startApp` first. */
import { expect, vi } from 'vitest';
import { ann, db, onServer, page, site, today } from '#lib/offline/testing.ts';
import { addLogEntry } from '#lib/server/log/entries.ts';
import type { Meal } from '../meals.ts';

const SOON = { timeout: 20_000, interval: 50 };
export const soon = (check: () => unknown) => vi.waitFor(check, SOON);
export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
export const path = () => new URL(page.url()).pathname;

/** Added at the same moment as the rest, as a saved meal's foods can be. */
const TOGETHER = new Date();
export const food = (name: string, meal: Meal = 'breakfast', day = today) =>
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId: ann,
		day,
		meal,
		addedBy: 'person',
		isEstimate: false,
		name,
		calories: 100,
		fibre: 2,
		createdAt: TOGETHER
	});

export const stored = (day = today) => onServer(ann, day).map(({ name }) => name);
/** The foods on the page, in order. */
export const listed = () =>
	page.$$eval('a.food .name', (all) => all.map((one) => one.textContent!.trim()));
export const seeListed = (...names: string[]) =>
	soon(async () => expect(await listed()).toEqual(names));
export const total = (meal: Meal = 'breakfast') =>
	page.$eval(`[data-meal="${meal}"] .head`, (one) => one.textContent!.match(/\d+/)?.[0]);

/** Where a food is on the screen, once it has stopped moving. */
export async function row(name: string) {
	const [found] = await page.$$(`::-p-xpath(//a[contains(@class,"food")][contains(.,"${name}")])`);
	let last = '';
	await soon(async () => {
		const now = JSON.stringify(await found.boundingBox());
		const still = now === last;
		last = now;
		expect(still).toBe(true);
	});
	const { x, y, width, height } = (await found.boundingBox())!;
	return { left: x, right: x + width, y: y + height / 2, width };
}

/** Puts a finger down near the right of a food, and moves it sideways and down. It stays there. */
export async function slide(name: string, by: number, { down = 0, from = -40 } = {}) {
	const { right, y } = await row(name);
	const start = Math.min(right, await page.evaluate(() => innerWidth)) + from;
	const finger = await page.touchscreen.touchStart(start, y);
	for (let step = 1; step <= 10; step++) {
		await finger.move(start + (by * step) / 10, y + (down * step) / 10);
	}
	return finger;
}

export async function swipe(...args: Parameters<typeof slide>) {
	await (await slide(...args)).end();
}

export const button = () => page.$('[data-delete]');
export const seeOpen = async () => {
	await page.waitForSelector('[data-delete]');
	// It glides to where it rests.
	await soon(async () =>
		expect(await page.$eval('.swiped > .food', (one) => getComputedStyle(one).translate)).toBe(
			'-88px'
		)
	);
};
export const seeClosed = () => soon(async () => expect(await button()).toBeNull());
export const tapDelete = async () => {
	await seeOpen();
	const { x, y, width, height } = (await (await button())!.boundingBox())!;
	await page.touchscreen.tap(x + width / 2, y + height / 2);
};
export const removals = () => site.requests.filter((one) => /remove|DELETE/.test(one));
