/** Folding meals, moving what's waiting on the device, and the edit screen, in real Chrome. */
import { eq } from 'drizzle-orm';
import { expect, test, vi } from 'vitest';
import {
	ago,
	allSent,
	ann,
	db,
	eat,
	eatOften,
	onServer,
	open,
	page,
	press,
	queued,
	reopen,
	see,
	seeNothingLogged,
	site,
	startApp,
	text,
	today,
	use
} from '#lib/offline/testing.ts';
import { createdFoods } from '#lib/server/db/schema.ts';
import { addLogEntry, removeEntry } from '#lib/server/log/entries.ts';
import type { Meal } from './meals.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const soon = (check: () => unknown) => vi.waitFor(check, SOON);
const path = () => new URL(page.url()).pathname;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The foods listed in a meal, in order. */
const listed = (meal: Meal) =>
	page.$$eval(`[data-meal="${meal}"] a.food .name`, (all) => all.map((one) => one.textContent));
const stored = (meal: Meal) =>
	onServer(ann)
		.filter((entry) => entry.meal === meal)
		.map(({ name }) => name);
const fold = (meal: Meal) => press(`[data-meal="${meal}"] .fold`);
const expanded = (meal: Meal) =>
	page.$eval(`[data-meal="${meal}"] .fold`, (one) => one.getAttribute('aria-expanded'));

/** Adds an often-logged food at breakfast, then goes to Today. */
async function add(name: string) {
	await open('/add?meal=breakfast');
	await press(`button[aria-label="Add ${name}"]`);
	await see(`Added ${name}`);
	await press('header a[aria-label="Close"]');
	await page.waitForSelector('[data-meal]');
}

const middle = (selector: string) =>
	page.$eval(selector, (element) => {
		element.scrollIntoView({ block: 'center' });
		const { x, y, width, height } = element.getBoundingClientRect();
		return { x: x + width / 2, y: y + height / 2 };
	});

/** Holds a food with a finger and drops it on a meal's name. */
async function drag(name: string, to: Meal) {
	const from = await middle(`a.food[href$="${await idOf(name)}"]`);
	const finger = await page.touchscreen.touchStart(from.x, from.y);
	await wait(450);
	for (let look = 0; look < 2; look++) {
		const { x, y } = await page.$eval(`[data-meal="${to}"] h2`, (element) => {
			const box = element.getBoundingClientRect();
			return { x: box.x + 20, y: box.y + box.height / 2 };
		});
		await finger.move(x, y);
		await wait(50);
	}
	await finger.end();
}

const idOf = (name: string) =>
	page.$$eval(
		'a.food',
		(all, name) =>
			all
				.find((one) => one.textContent!.includes(name))!
				.getAttribute('href')!
				.split('/')
				.at(-1)!,
		name
	);

test('a folded meal stays folded after a reload, on other days and offline', async () => {
	eat(ann, today, 'Toast', 230);
	eat(ann, today, 'Eggs', 181);
	eat(ann, ago(1), 'Porridge');
	await use();
	expect(await expanded('breakfast')).toBe('true');
	expect(await page.$('[data-meal="lunch"] .fold')).toBeNull();

	await page.focus('[data-meal="breakfast"] .fold');
	await page.keyboard.press('Enter');

	expect(await expanded('breakfast')).toBe('false');
	const card = () => page.$eval('[data-meal="breakfast"]', (one) => (one as HTMLElement).innerText);
	expect((await card()).replace(/\s+/g, ' ')).toBe('Breakfast 411 kcal Toast, Eggs');
	expect(await page.$('[data-meal="breakfast"] a[href^="/add"]')).not.toBeNull();

	await open();
	await soon(async () => expect(await expanded('breakfast')).toBe('false'));
	await open(`/?day=${ago(1)}`);
	await soon(async () => expect(await expanded('breakfast')).toBe('false'));
	await site.set('stopped');
	await reopen();
	await see("You're offline");
	// The message can show before the saved day does.
	await soon(async () => expect(await expanded('breakfast')).toBe('false'));

	await fold('breakfast');
	await reopen();
	await see("You're offline");
	await soon(async () => expect(await expanded('breakfast')).toBe('true'));
});

test('a meal with a refused food is open, even if it was folded', async () => {
	eat(ann, today, 'Toast');
	const food = eatOften(ann, 'Flat white');
	await use();
	await fold('breakfast');
	await site.set('stopped');
	await add('Flat white');
	expect(await listed('breakfast')).toEqual([]);

	db.update(createdFoods).set({ deletedAt: new Date() }).where(eq(createdFoods.id, food)).run();
	await site.set('up');

	await see("Couldn't be saved");
	expect(await listed('breakfast')).toEqual(['Toast', 'Flat white']);
	expect(await page.$('[data-meal="breakfast"] .fold')).toBeNull();

	// It can be moved, and stays refused.
	await drag('Flat white', 'dinner');
	await see('Moved Flat white to dinner');
	expect(await queued()).toMatchObject([{ state: 'refused', meal: 'dinner' }]);
	expect(await expanded('breakfast')).toBe('false');
	await press('button[aria-label="Send again, Flat white"]');
	await soon(() => expect(stored('dinner')).toEqual(['Flat white']));
});

test('+ adds to its meal and the day on screen, with or without a connection', async () => {
	await use();
	for (const mode of ['up', 'stopped'] as const) {
		await site.set(mode);
		await open(`/?day=${ago(1)}`);
		await press('[data-meal="snacks"] a[aria-label="Add to snacks"]');
		await see('Add to snacks');
		expect(new URL(page.url()).search).toBe(`?day=${ago(1)}&meal=snacks`);
	}
});

test("undoing a copy removes only what was copied, and the copies keep yesterday's order", async () => {
	for (const name of ['Toast', 'Eggs', 'Jam']) eat(ann, ago(1), name);
	const byHand = { userId: ann, day: today, addedBy: 'person', isEstimate: false } as const;
	addLogEntry(db, { ...byHand, id: crypto.randomUUID(), meal: 'lunch', name: 'Soup' });
	await use();
	await press('button[aria-label="Copy yesterday\'s breakfast"]');
	await see("Added yesterday's breakfast");
	// The message can show before the day has been loaded again.
	await soon(async () => expect(await listed('breakfast')).toEqual(['Toast', 'Eggs', 'Jam']));

	await press('button.undo');
	await soon(() => expect(onServer(ann).map(({ name }) => name)).toEqual(['Soup']));
	expect(onServer(ann, ago(1))).toHaveLength(3);
});

test('"Copy to today" adds the food to its meal today, and undo removes only the copy', async () => {
	const past = ago(2);
	const byHand = { userId: ann, meal: 'lunch', addedBy: 'person', isEstimate: false } as const;
	const rice = { name: 'Rice', amount: 90, amountUnit: 'g', calories: 117, protein: 2.4 } as const;
	const typed = { name: null, calories: 250 };
	const ids = { rice: crypto.randomUUID(), typed: crypto.randomUUID() };
	addLogEntry(db, { ...byHand, ...rice, id: ids.rice, day: past });
	addLogEntry(db, { ...byHand, ...typed, id: ids.typed, day: past });
	eat(ann, today, 'Toast');
	await use();
	const originals = onServer(ann, past);

	for (const [id, values, says] of [
		[ids.rice, rice, 'Added Rice to today'],
		[ids.typed, typed, 'Added typed-in calories to today']
	] as const) {
		await open(`/today/entry/${id}`);
		await press('button::-p-text(Copy to today)');
		await see(says);
		expect(path()).toBe('/');
		expect(new URL(page.url()).search).toBe(`?day=${past}`);
		expect(onServer(ann)).toMatchObject([{ name: 'Toast' }, { ...values, meal: 'lunch' }]);
		expect(onServer(ann, past)).toEqual(originals);

		await press('button.undo');
		await soon(() => expect(onServer(ann).map(({ name }) => name)).toEqual(['Toast']));
		expect(onServer(ann, past)).toEqual(originals);
	}
});

test("a copy to today that can't be saved stays on the food's screen and says why", async () => {
	eat(ann, ago(1), 'Porridge');
	const [{ id }] = onServer(ann, ago(1));
	await use();
	await open(`/today/entry/${id}`);
	// Deleted elsewhere since the screen was opened.
	removeEntry(db, ann, id);

	await press('button::-p-text(Copy to today)');

	await see('Those entries have changed. Reload the page and try again.');
	expect(path()).toBe(`/today/entry/${id}`);
	expect(onServer(ann)).toEqual([]);
});

test('a waiting food moves offline, survives closing the app, and is sent to its new meal', async () => {
	eatOften(ann, 'Oat milk');
	eatOften(ann, 'Granola');
	eat(ann, today, 'Toast');
	await use();
	await site.set('stopped');
	await add('Oat milk');
	await add('Granola');
	await see("You're offline");

	await drag('Oat milk', 'lunch');
	await see('Moved Oat milk to lunch');
	expect(path()).toBe('/');
	await press('button.undo');
	await soon(async () =>
		expect(await listed('breakfast')).toEqual(['Toast', 'Oat milk', 'Granola'])
	);
	await drag('Oat milk', 'lunch');
	await soon(async () => expect(await listed('lunch')).toEqual(['Oat milk']));

	// One that's saved can't.
	await drag('Toast', 'lunch');
	await see('Moving this needs a connection');
	expect(await listed('breakfast')).toEqual(['Toast', 'Granola']);
	expect(path()).toBe('/');

	await reopen();
	await soon(async () => expect(await listed('lunch')).toEqual(['Oat milk']));
	await site.set('up');
	await soon(() => expect(stored('lunch')).toEqual(['Oat milk']));
	await soon(() => expect(stored('breakfast')).toEqual(['Toast', 'Granola']));
	await allSent();
});

test('undo works once the food has been sent since the move', async () => {
	for (const name of ['Rye bread', 'Kefir', 'Muesli']) eatOften(ann, name);
	await use();
	await site.set('stopped');
	for (const name of ['Rye bread', 'Kefir', 'Muesli']) await add(name);
	await drag('Kefir', 'lunch');
	await see('Moved Kefir to lunch');
	// Has the focus, so that it stays.
	await page.focus('button.undo');

	await site.set('up');
	await soon(() => expect(stored('lunch')).toEqual(['Kefir']));
	await soon(() => expect(stored('breakfast')).toEqual(['Rye bread', 'Muesli']));
	await press('button.undo');
	await soon(() => expect(stored('breakfast')).toEqual(['Rye bread', 'Kefir', 'Muesli']));
	expect(onServer(ann)).toHaveLength(3);
	await allSent();
});

test('moved after the answer to a send was lost, it ends up once, in the last meal', async () => {
	eatOften(ann, 'Smoothie');
	await use();
	await open('/add?meal=breakfast');
	const answer = site.hold('/api/entries');
	await press('button[aria-label="Add Smoothie"]');
	await answer.answered;
	await site.set('stopped');
	answer.release();
	await see('Added Smoothie');
	await press('header a[aria-label="Close"]');
	await see('Waiting to send');
	expect(stored('breakfast')).toEqual(['Smoothie']);

	await drag('Smoothie', 'lunch');
	await see('Moved Smoothie to lunch');
	await site.set('up');

	await soon(() => expect(stored('lunch')).toEqual(['Smoothie']));
	await soon(async () => expect(await text()).not.toContain('Waiting to send'));
	expect(onServer(ann)).toHaveLength(1);
	expect([await listed('breakfast'), await listed('lunch')]).toEqual([[], ['Smoothie']]);
});

test('moved while it is being sent, it ends up once, in the last meal, and can be undone', async () => {
	eatOften(ann, 'Cocoa');
	await use();
	await open('/add?meal=breakfast');
	const answer = site.hold('/api/entries');
	await press('button[aria-label="Add Cocoa"]');
	await answer.answered;
	await see('Added Cocoa');
	await press('header a[aria-label="Close"]');
	await page.waitForSelector('a.food');
	expect(await queued()).toMatchObject([{ state: 'waiting', meal: 'breakfast' }]);

	await drag('Cocoa', 'dinner');
	await see('Moved Cocoa to dinner');
	expect(await listed('dinner')).toEqual(['Cocoa']);
	answer.release();

	await soon(() => expect(stored('dinner')).toEqual(['Cocoa']));
	await soon(async () => expect((await queued()).some((e) => e.state === 'waiting')).toBe(false));
	await press('button.undo');
	await soon(() => expect(stored('breakfast')).toEqual(['Cocoa']));
	await soon(async () => expect(await listed('breakfast')).toEqual(['Cocoa']));
	expect(onServer(ann)).toHaveLength(1);
});

test("a waiting food's edit screen opens offline and online, and moves it with only a keyboard", async () => {
	eatOften(ann, 'Barley tea');
	await use();
	await site.set('stopped');
	await add('Barley tea');
	await press('a.food');
	await see('Waiting to send.');
	await see('Caffeine');
	expect((await text()).replace(/\s+/g, ' ')).toContain('Amount 200 ml');
	expect(await page.$$('main input:not([type="radio"])')).toEqual([]);
	// Save is at the foot, so nothing can cover it.
	expect(await page.$('.bottom-bar')).toBeNull();

	await page.focus('input[value="breakfast"]');
	await page.keyboard.press('ArrowRight');
	await page.waitForSelector('::-p-aria([name="Lunch"][role="radio"]):checked');
	await page.focus('button[type="submit"]');
	await page.keyboard.press('Enter');
	await soon(async () => expect(await listed('lunch')).toEqual(['Barley tea']));

	// The app is reached, and the server fails on what's sent.
	await page.setRequestInterception(true);
	page.on('request', (request) =>
		request.url().endsWith('/api/entries') ? request.abort() : request.continue()
	);
	await site.set('up');
	await soon(async () => expect(await text()).not.toContain("You're offline"));
	await soon(async () => expect(await listed('lunch')).toEqual(['Barley tea']));
	await press('a.food');
	await see('Waiting to send.');
	expect(path()).toMatch(/^\/today\/waiting\//);
	await press('.screen button.delete');
	await seeNothingLogged();
	expect(onServer(ann)).toEqual([]);
});

test('a refused food can have its amount and meal changed, and then be sent', async () => {
	const food = eatOften(ann, 'Horchata');
	await use();
	await site.set('stopped');
	await add('Horchata');
	db.update(createdFoods).set({ deletedAt: new Date() }).where(eq(createdFoods.id, food)).run();
	await site.set('up');
	await see("Couldn't be saved");
	await press('a.food');
	const amount = await page.waitForSelector('form input[inputmode="decimal"]');
	await amount!.click({ count: 3 });
	await amount!.type('0');
	await press('button[type="submit"]');
	await see('Enter an amount above 0.');
	await amount!.click({ count: 3 });
	await amount!.type('100');
	// Its values follow.
	await soon(async () => expect((await text()).replace(/\s+/g, ' ')).toContain('Calories 50 kcal'));
	await press('input[value="dinner"]');
	await press('button[type="submit"]');

	await soon(async () => expect(await listed('dinner')).toEqual(['Horchata']));
	expect(await queued()).toMatchObject([{ state: 'refused', meal: 'dinner' }]);
	await press('button[aria-label="Send again, Horchata"]');
	await soon(() =>
		expect(onServer(ann)).toMatchObject([{ meal: 'dinner', amount: 100, calories: 50 }])
	);
});

test('a long name is cut to one line, with the AI star right after it, on every layout', async () => {
	const long = "Sainsbury's all butter pain au chocolat, two from the bakery counter "
		.repeat(3)
		.trim();
	const waiting = `Waiting ${long}`;
	const food = { userId: ann, day: today, isEstimate: true, calories: 1234 } as const;
	for (const name of ['Toast', long]) {
		addLogEntry(db, { ...food, id: crypto.randomUUID(), meal: 'lunch', addedBy: 'ai', name });
	}
	eatOften(ann, waiting);
	await use();
	await site.set('stopped');
	await add(waiting);

	/** The rows that show, whether they're in the list or the table. */
	const rows = () =>
		page.$$eval('[data-meal] a.food, [data-meal] tr.row', (all) =>
			all
				.filter((row) => row.checkVisibility())
				.map((row) => {
					const name = row.querySelector<HTMLElement>('.name')!;
					const star = row.querySelector('.ai')?.getBoundingClientRect();
					const box = name.getBoundingClientRect();
					const after = row.querySelector('.kcal, td:nth-of-type(1)')!.getBoundingClientRect();
					return {
						name: name.textContent,
						height: row.getBoundingClientRect().height,
						lines: Math.round(box.height / parseFloat(getComputedStyle(name).lineHeight)),
						cut: name.scrollWidth > name.clientWidth,
						star: star && {
							gap: star.left - box.right,
							room: after.left - star.right,
							inLine: star.top < box.bottom && star.bottom > box.top,
							width: star.width
						}
					};
				})
		);

	const session = await page.createCDPSession();
	const layouts = [
		{ layout: '', width: 390, height: 844, insets: { top: 47, bottom: 34 } },
		{ layout: 'column', width: 466, height: 678, insets: { right: 84 } },
		{ layout: 'split', width: 951, height: 669, insets: { right: 84 } },
		{ layout: 'upright', width: 669, height: 869, insets: { top: 82, bottom: 34 } },
		{ layout: '', width: 1280, height: 800, insets: {} }
	];
	for (const { layout, width, height, insets } of layouts) {
		const where = `${layout || 'no layout'} at ${width}`;
		await page.setViewport({ width, height, isMobile: true, hasTouch: true });
		await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
		await page.waitForFunction(
			(name) => (document.documentElement.dataset.layout ?? '') === name,
			{},
			layout
		);

		await soon(async () => expect(await rows(), where).toHaveLength(3));
		const all = await rows();
		const short = all.find((row) => row.name === 'Toast')!;
		const cut = all.find((row) => row.name === long)!;
		const queuedRow = all.find((row) => row.name === waiting)!;

		expect(short, where).toMatchObject({ lines: 1, cut: false });
		for (const row of [cut, queuedRow]) expect(row, where).toMatchObject({ lines: 1, cut: true });
		expect(cut.height, where).toBe(short.height);
		for (const { star } of [short, cut]) {
			expect(star, where).toMatchObject({ inLine: true, width: 16 });
			expect(star!.gap, where).toBeCloseTo(4, 0);
			expect(star!.room, where).toBeGreaterThanOrEqual(0);
		}
		const wider = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
		expect(wider, where).toBeLessThanOrEqual(0);
	}
});
