import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { openParts, type Parts } from './testing/browser.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

let parts: Parts;
let page: Page;

beforeAll(async () => {
	parts = await openParts();
});
afterAll(() => parts?.close());
beforeEach(async () => {
	page = await parts.open();
});

const text = () => page.evaluate(() => document.body.innerText);
const see = (words: string) => vi.waitFor(async () => expect(await text()).toContain(words));
const button = (name: string) => page.waitForSelector(`button ::-p-text(${name})`);
const press = async (name: string) => (await button(name))!.click();
const isOpen = () => page.$eval('dialog', (dialog) => dialog.open);
const focused = () =>
	page.evaluate(
		() => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent
	);

test('everything that can be pressed is named, and at least 44 x 44px', async () => {
	await press('Fail');
	await see("Couldn't save");
	const check = () =>
		page.evaluate(() => {
			const controls = [...document.querySelectorAll<HTMLElement>('button, a, input')];
			return controls
				.filter((control) => control.checkVisibility())
				.map((control) => {
					const labels = [...((control as HTMLInputElement).labels ?? [])];
					// The boxes around an input are part of it: a tap on them goes to it.
					const around = control.closest('.search') ?? (control.closest('label') || control);
					const { width, height } = around.getBoundingClientRect();
					const name =
						control.getAttribute('aria-label') ??
						(labels[0] ?? control).textContent!.replace(/\s+/g, ' ').trim();
					return { name, small: width < 44 || height < 44 };
				});
		});
	const onPage = await check();
	await press('Open the panel');
	await page.waitForSelector('dialog[open]');
	const all = [...onPage, ...(await check())];

	expect(all.length).toBeGreaterThan(20);
	expect(all.filter(({ name, small }) => !name || small)).toEqual([]);
});

describe('panel', () => {
	beforeEach(async () => {
		await press('Open the panel');
		await page.waitForSelector('dialog[open]');
		// Until it has finished sliding up.
		await page.evaluate(() =>
			Promise.all(document.getAnimations().map((animation) => animation.finished))
		);
	});

	/** Drags a finger from the title. */
	async function drag(...distances: number[]) {
		const title = (await page.$('dialog h2'))!;
		const { x, y } = await title.clickablePoint();
		const finger = await page.touchscreen.touchStart(x, y);
		for (const distance of distances) await finger.move(x, y + distance);
		return finger;
	}
	const top = () => page.$eval('.panel', (panel) => panel.getBoundingClientRect().top);

	test('closes with its X, and puts the focus back', async () => {
		expect(await focused()).toBe('Close');
		await page.click('button[aria-label="Close"]');
		await vi.waitFor(async () => expect(await isOpen()).toBe(false));
		expect((await focused())?.trim()).toBe('Open the panel');
	});

	test('closes with a tap on the page behind, but not on the panel', async () => {
		await (await page.$('dialog h2'))!.tap();
		expect(await isOpen()).toBe(true);
		await page.touchscreen.tap(195, 40);
		await vi.waitFor(async () => expect(await isOpen()).toBe(false));
	});

	test('closes with Escape, and from the page', async () => {
		await page.keyboard.press('Escape');
		await vi.waitFor(async () => expect(await isOpen()).toBe(false));
		await press('Open the panel');
		await press('Add to dinner');
		await vi.waitFor(async () => expect(await isOpen()).toBe(false));
	});

	test('follows a finger down, and closes when let go far enough', async () => {
		const before = await top();
		const finger = await drag(20, 60, 150);
		await vi.waitFor(async () => expect(await top()).toBeCloseTo(before + 150, 0));
		await finger.end();
		await vi.waitFor(async () => expect(await isOpen()).toBe(false));
	});

	test('goes back up when it was only dragged a little', async () => {
		const before = await top();
		const finger = await drag(20, 50);
		await finger.end();
		await vi.waitFor(async () => expect(await top()).toBeCloseTo(before, 0));
		expect(await isOpen()).toBe(true);
	});

	test('keeps following the first finger when a second one lifts or is cancelled', async () => {
		const before = await top();
		const finger = await drag(20, 60, 150);
		const title = (await page.$('dialog h2'))!;
		const { x, y } = await title.clickablePoint();

		const second = await page.touchscreen.touchStart(x + 40, y);
		await second.end();
		await page.$eval('.panel', (panel) =>
			panel.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 999, bubbles: true }))
		);
		expect(await isOpen()).toBe(true);
		await finger.move(x, y + 30);
		// The title has moved down with the panel, so `y` is 150px below where the drag began.
		await vi.waitFor(async () => expect(await top()).toBeCloseTo(before + 180, 0));

		await finger.end();
		await vi.waitFor(async () => expect(await isOpen()).toBe(false));
	});
});

describe('stepper', () => {
	const field = async () => {
		const id = await page.$$eval('label', (labels) => {
			return labels.find((label) => label.textContent!.includes('Weight in kg'))!.htmlFor;
		});
		return (await page.$(`#${id}`))!;
	};
	const step = async (name: 'Less' | 'More') => {
		await page.click(`main .stepper button[aria-label="${name}"]`);
	};
	const type = async (typed: string) => {
		const input = await field();
		await input.click({ count: 3 });
		await page.keyboard.press('Backspace');
		await input.type(typed);
	};

	test('goes up and down by its step', async () => {
		await step('More');
		await see('Weight 78.5.');
		await step('Less');
		await step('Less');
		await see('Weight 78.3.');
	});

	test('can be typed in, and keeps what was typed', async () => {
		await type('80.');
		await see('Weight 80.');
		expect(await (await field()).evaluate((input) => (input as HTMLInputElement).value)).toBe(
			'80.'
		);
		await step('More');
		await see('Weight 80.1.');
	});

	test("says when what's typed isn't an amount", async () => {
		await type('abc');
		await see('Weight none.');
		expect(await (await field()).evaluate((input) => input.getAttribute('aria-invalid'))).toBe(
			'true'
		);
	});

	test('a chip fills it in, and is only marked while it matches', async () => {
		const pressed = () =>
			page.$$eval('[aria-pressed="true"]', (chips) =>
				chips.map((chip) => chip.textContent!.trim())
			);
		await press('Open the panel');
		await see('1 fillet');
		expect(await pressed()).toEqual(['1 fillet, 130 g']);
		await press('2 fillets, 260 g');
		await see('Amount 260.');
		expect(await pressed()).toEqual(['2 fillets, 260 g']);
		await page.click('dialog button[aria-label="More"]');
		await see('Amount 270.');
		expect(await pressed()).toEqual([]);
	});
});

describe('message', () => {
	/** Makes the page's timers ten times as fast, so 8 seconds is 0.8. */
	beforeEach(() =>
		page.evaluate(() => {
			const real = window.setTimeout.bind(window);
			window.setTimeout = ((run: () => void, wait = 0) => real(run, wait / 10)) as never;
		})
	);
	const wait = (time: number) => new Promise((done) => setTimeout(done, time));
	const UNDO = '.message .undo';

	test('with Undo goes after 8 seconds', async () => {
		await press('Add');
		await page.waitForSelector(UNDO);
		await wait(400);
		expect(await page.$(UNDO)).not.toBeNull();
		await vi.waitFor(async () => expect(await page.$(UNDO)).toBeNull(), 2000);
	});

	test('stays while it has the focus', async () => {
		await press('Add');
		await page.focus(UNDO);
		await wait(1500);
		expect(await page.$(UNDO)).not.toBeNull();
		await page.$eval(UNDO, (undo) => (undo as HTMLElement).blur());
		await vi.waitFor(async () => expect(await page.$(UNDO)).toBeNull(), 2000);
	});

	test('Undo works from the keyboard', async () => {
		await press('Add');
		await page.focus(UNDO);
		await page.keyboard.press('Enter');
		await see('Undone 1.');
	});

	test('about a problem stays until it is dismissed', async () => {
		await press('Fail');
		await see("Couldn't save");
		await wait(1500);
		await page.click('button[aria-label="Dismiss"]');
		await vi.waitFor(async () => expect(await text()).not.toContain("Couldn't save"));
	});
});
