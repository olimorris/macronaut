import type { Page } from 'puppeteer-core';
import { expect, test, vi } from 'vitest';
import { offFoods, usdaFoods } from '#lib/server/db/schema.ts';
import { addLogEntry } from '#lib/server/log/entries.ts';
import { saveMeal } from '#lib/server/meals/index.ts';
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
	title,
	today,
	use
} from './testing.ts';

/** Adding without a connection, and sending it once there is one. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const gone = (words: string) =>
	vi.waitFor(
		async () => expect((await text()).toLowerCase()).not.toContain(words.toLowerCase()),
		SOON
	);
/** Waits for this many foods to say that they're waiting. */
const seeWaiting = (count: number) =>
	vi.waitFor(
		async () => expect((await text()).split('Waiting to send')).toHaveLength(count + 1),
		SOON
	);
const stored = (entries: object[], day = today) =>
	vi.waitFor(() => expect(onServer(ann, day)).toMatchObject(entries), SOON);

/** Goes from Add food to Today, once something has been added. */
async function toToday() {
	await see('Added ');
	await press('header a[aria-label="Close"]');
}

/** Adds an often-logged food at its usual amount, then goes to Today. */
async function add(name: string, query = '?meal=breakfast') {
	await open(`/add${query}`);
	await press(`button[aria-label="Add ${name}"]`);
	await toToday();
}

/** Moves the clock of a page that's about to open, by whole days. */
const later = (days: number) => (page: Page) =>
	page.evaluateOnNewDocument((days) => {
		const Real = Date;
		const moved = days * 24 * 60 * 60 * 1000;
		globalThis.Date = class extends Real {
			constructor(...args: []) {
				super(...((args.length ? args : [Real.now() + moved]) as []));
			}
		} as DateConstructor;
	}, days);

test('a food added offline shows in Today, survives closing the app, and is stored once', async () => {
	eat(ann, today, 'Toast', 230);
	eatOften(ann, 'Flat white');
	// Add food is never opened first.
	await use();
	await site.set('stopped');
	await reopen();
	await press('nav[aria-label="Main"] a[href^="/add"]');
	await see('You can add foods you often log');
	await page.waitForSelector('select[aria-label="Meal"]');
	await page.select('select[aria-label="Meal"]', 'breakfast');
	await press('button[aria-label="Add Flat white"]');
	await toToday();

	await see('Waiting to send');
	await see('No connection. 1 food waiting to send');
	await see('330');
	await reopen();
	await see('Waiting to send');
	await page.setViewport({ width: 1200, height: 900 });
	await see('Waiting to send');
	await see('330 kcal');
	// The food's fat isn't known.
	await see('or more');
	expect(await text()).not.toContain('means at least');

	await site.set('up');
	await stored([
		{ name: 'Toast' },
		{ name: 'Flat white', meal: 'breakfast', amount: 200, calories: 100, fat: null }
	]);
	await gone('Waiting to send');
	await gone('No connection.');
	await see('330 kcal');
	await reopen();
	await see('Flat white');
	const names = await page.$$eval('[data-meal="breakfast"] a.food .name', (all) =>
		all.map((one) => one.textContent)
	);
	expect(names).toEqual(['Toast', 'Flat white']);
	expect(onServer(ann)).toHaveLength(2);
});

test('a USDA food logged before can be added offline, and is stored once', async () => {
	const usdaFoodId = db
		.insert(usdaFoods)
		.values({ code: 'fndds-99999999', name: 'Test cheese', per: 'g', calories: 400 })
		.returning()
		.get().id;
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId: ann,
		day: ago(2),
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name: 'Test cheese',
		usdaFoodId,
		amount: 50,
		amountUnit: 'g',
		calories: 200
	});
	await use();
	await site.set('stopped');
	await reopen();
	await add('Test cheese');
	await see('Waiting to send');

	await site.set('up');
	await stored([{ name: 'Test cheese', usdaFoodId, amount: 50, calories: 200 }]);
	await gone('Waiting to send');
	await reopen();
	await see('Test cheese');
	expect(onServer(ann)).toHaveLength(1);
});

test('"Often at" credits Open Food Facts offline, for a meal that lists a food from it', async () => {
	const food = { barcode: '5012345678900', name: 'Oat bar', per: 'g', calories: 450 } as const;
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId: ann,
		day: ago(2),
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name: food.name,
		offFoodId: db.insert(offFoods).values(food).returning().get().id,
		amount: 40,
		amountUnit: 'g',
		calories: 180
	});
	eatOften(ann, 'Oat latte', 'dinner');
	await use();
	await site.set('stopped');
	await reopen('/add?meal=breakfast');
	await see('You can add foods you often log');
	await see('Oat bar');
	await see('Contains information from');

	await page.select('select[aria-label="Meal"]', 'dinner');
	await see('Oat latte');
	await gone('Contains information from');
});

test('another amount can be added, at another meal', async () => {
	eatOften(ann, 'Oat latte', 'dinner');
	await use();
	await site.set(502);
	await open('/add?meal=dinner');
	await see('Oat latte');
	await page.evaluate(() =>
		[...document.querySelectorAll('button')]
			.find((button) => button.textContent!.includes('200 ml'))!
			.click()
	);
	await press('button[aria-label="More"]');
	await press('form button[type="submit"]');
	await see('Waiting to send');

	await site.set('up');
	await stored([{ meal: 'dinner', amount: 210, calories: 105 }]);
	// The offline page, opened again, may send it a second time. Left on its way, that would store it
	// again after the next test has emptied the log.
	await allSent();
});

test('a saved meal waits as one entry for each of its foods', async () => {
	const milk = eatOften(ann, 'Oat milk');
	saveMeal(db, ann, {
		name: 'Usual',
		items: [
			{ kind: 'food', source: 'created', foodId: milk, amount: 100 },
			{
				kind: 'typed',
				name: 'Muffin',
				amount: null,
				amountUnit: null,
				...{ calories: 300, protein: null, carbs: null, fat: null },
				...{ saturatedFat: null, sugar: null, fibre: null, salt: 1, alcohol: 14, caffeine: null },
				isEstimate: true
			}
		]
	});
	await use();
	await site.set('stopped');
	await reopen('/meals?meal=lunch');
	await press('button[aria-label="Add Usual"]');
	await seeWaiting(2);

	await site.set('up');
	await stored([
		{ name: 'Oat milk', meal: 'lunch', amount: 100, calories: 50, createdFoodId: milk },
		{
			name: 'Muffin',
			meal: 'lunch',
			amount: null,
			calories: 300,
			salt: 1,
			alcohol: 14,
			isEstimate: true
		}
	]);
	await gone('Waiting to send');
	await allSent();
});

test('a day that was never loaded can be opened and added to', async () => {
	eatOften(ann, 'Espresso');
	await use();
	await site.set('stopped');
	await reopen('/', later(1));
	await see(title(ago(-1), ago(-1)));
	await press('nav[aria-label="Main"] a[href^="/add"]');
	await page.waitForSelector('select[aria-label="Meal"]');
	await page.select('select[aria-label="Meal"]', 'breakfast');
	await press('button[aria-label="Add Espresso"]');
	await toToday();

	await see('Waiting to send');
	await see(title(ago(-1), ago(-1)));
	expect(await queued()).toMatchObject([{ day: ago(-1) }]);
});

test('an entry keeps its day and meal when sent on a later day from another time zone', async () => {
	eatOften(ann, 'Cortado', 'snacks');
	await use();
	await site.set('stopped');
	await add('Cortado', '?meal=snacks');
	await see('Waiting to send');

	await site.set('up');
	await reopen('/', async (page) => {
		await page.emulateTimezone('Pacific/Kiritimati');
		await later(3)(page);
	});
	await stored([{ name: 'Cortado', day: today, meal: 'snacks' }]);
	await allSent();
});

test('if the connection drops before the server saves, it is sent when that returns', async () => {
	eatOften(ann, 'Mocha');
	await use();
	await open('/add?meal=breakfast');
	await site.set('silent');
	await press('button[aria-label="Add Mocha"]');
	// Still being sent when the app is closed.
	await vi.waitFor(() => expect(site.requests.join()).toContain('GET /health'), SOON);
	await vi.waitFor(async () => expect(await queued()).toHaveLength(1), SOON);
	expect(onServer(ann)).toEqual([]);

	await site.set('up');
	await reopen();
	await stored([{ name: 'Mocha' }]);
	await gone('Waiting to send');
	await allSent();
});

/** Adds a food that the server stores, and loses the answer. */
async function loseTheAnswer(name: string) {
	await open('/add?meal=breakfast');
	const answer = site.hold('/api/entries');
	await press(`button[aria-label="Add ${name}"]`);
	await answer.answered;
	await site.set('stopped');
	answer.release();
	expect(onServer(ann)).toMatchObject([{ name }]);
	await toToday();
	await see('Waiting to send');
}

test('if it drops after the server saves, the entry is stored and shown once', async () => {
	eatOften(ann, 'Macchiato');
	await use();
	await loseTheAnswer('Macchiato');

	await site.set('up');
	await vi.waitFor(async () => expect((await queued())[0]?.state).not.toBe('waiting'), SOON);
	await gone('Waiting to send');
	await reopen();
	await see('Macchiato');
	expect(onServer(ann)).toHaveLength(1);
	expect((await text()).match(/Macchiato/g)).toHaveLength(1);
});

test("removing one the server may have removes the server's copy too", async () => {
	eatOften(ann, 'Ristretto');
	await use();
	await loseTheAnswer('Ristretto');
	await press('button[aria-label="Remove Ristretto"]');
	// The message that it was added goes too.
	await gone('Ristretto');

	await site.set('up');
	await stored([]);
	await reopen();
	await seeNothingLogged();
	expect(await text()).not.toContain('Ristretto');
});

/** Holds back a page's read of the saved days, once it knows whose they are, until `release`. */
const holdDays = (page: Page) =>
	page.evaluateOnNewDocument(() => {
		const held = window as unknown as { holding?: boolean; release?: boolean };
		const get = IDBObjectStore.prototype.get;
		IDBObjectStore.prototype.get = function (key) {
			// The lists are read just before the days. Only one transaction can write at a time.
			if (key === 'lists' && !held.holding) {
				held.holding = true;
				const opening = indexedDB.open('macronaut-offline');
				opening.onsuccess = () => {
					const store = opening.result.transaction('offline', 'readwrite').objectStore('offline');
					const wait = () => {
						if (held.release) opening.result.close();
						else get.call(store, 'owner').onsuccess = wait;
					};
					wait();
				};
			}
			return get.call(this, key);
		};
	});

test('a saved day is not called unsaved while it is still being read', async () => {
	eat(ann, today, 'Toast');
	eatOften(ann, 'Cortado');
	await use();
	await site.set('stopped');
	await add('Cortado');
	await see('Waiting to send');

	await reopen('/', holdDays);
	await page.waitForFunction(() => (window as unknown as { holding?: boolean }).holding);
	// Long enough to draw whatever it would show meanwhile.
	await new Promise((done) => setTimeout(done, 500));
	// Anything that could be tapped now would be drawn again, and the tap lost.
	expect(await text()).not.toContain("This day isn't saved on this device");
	expect(await page.$('button[aria-label="Remove Cortado"]')).toBeNull();

	await page.evaluate(() => ((window as unknown as { release: boolean }).release = true));
	await see('Toast');
	await press('button[aria-label="Remove Cortado"]');
	await gone('Cortado');
	expect(await queued()).toEqual([]);
});

test('a waiting food still shows if the saved days cannot be read', async () => {
	eatOften(ann, 'Cortado');
	await use();
	await site.set('stopped');
	await add('Cortado');
	await see('Waiting to send');

	await reopen('/', (page) =>
		page.evaluateOnNewDocument(() => {
			const get = IDBObjectStore.prototype.get;
			IDBObjectStore.prototype.get = function (key) {
				if (key === 'days') throw new Error('Unreadable');
				return get.call(this, key);
			};
		})
	);
	await see('Cortado');
	await see('Waiting to send');
});

test('one that was never sent can be removed offline', async () => {
	eatOften(ann, 'Lungo');
	await use();
	await site.set('stopped');
	await add('Lungo');
	await see('Waiting to send');
	await press('button[aria-label="Remove Lungo"]');
	await gone('Waiting to send');
	expect(await queued()).toEqual([]);
});
