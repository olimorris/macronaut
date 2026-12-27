import { beforeEach, expect, test, vi } from 'vitest';
import { setGoal } from '#lib/server/goals/goals.ts';
import { addLogEntry } from '#lib/server/log/entries.ts';
import { addWeight } from '#lib/server/weight/weights.ts';
import { dayTitle } from '#lib/ui/format.ts';
import {
	ago,
	ann,
	db,
	disconnect,
	eat,
	emptyLogs,
	kept,
	page,
	press,
	reopen,
	see,
	site,
	startApp,
	text,
	title,
	today,
	use
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
startApp();

beforeEach(() => {
	for (let days = 0; days < 7; days++) eat(ann, ago(days), `Food ${days}`, 100 + days);
	setGoal(db, ann, ago(3), { calories: 2000, protein: 150, carbs: null, fat: null });
});

test('each of the last 7 days can be reached, with its entries, totals and targets', async () => {
	await use();
	await site.set('stopped');
	await reopen();

	for (let days = 0; days < 7; days++) {
		await see(title(ago(days)));
		await see(`Food ${days}`);
		// The target only covers the last 4 days.
		await see(days <= 3 ? (1900 - days).toLocaleString('en-GB') : String(100 + days));
		await see(days <= 3 ? 'kcal left' : 'kcal eaten');
		await see("You're offline. Days last updated at ");
		await press('a[aria-label="Previous day"]');
	}
	await see("This day isn't saved on this device");
	expect(await text()).not.toContain('kcal');
	expect(await text()).not.toContain('Nothing logged');

	await press('a[aria-label="Next day"]');
	await see('Food 6');
});

test('what AI added still says so, on a phone and on a wide screen', async () => {
	const byAi = { userId: ann, day: today, meal: 'lunch', addedBy: 'ai' } as const;
	addLogEntry(db, { ...byAi, id: crypto.randomUUID(), name: 'Eggs', isEstimate: false });
	addLogEntry(db, { ...byAi, id: crypto.randomUUID(), name: 'Stew', isEstimate: true });
	await use();
	await site.set('stopped');
	await reopen();
	await see("You're offline");
	await see('2 added by AI');

	for (const width of [390, 1200]) {
		await page.setViewport({ width, height: 900 });
		await vi.waitFor(async () => {
			// Inside the wait, because a redraw closes them.
			await page.$$eval('details.meal', (all) => all.forEach((meal) => (meal.open = true)));
			const shown = await text();
			expect(shown).toMatch(/Eggs[^\n]*\s+Added by AI\n/);
			expect(shown).toMatch(/Stew[^\n]*\s+Added by AI, estimate/);
			expect(shown).not.toMatch(/Food 0[^\n]*\s+Added by AI/);
		}, 20_000);
	}
});

test('a saved Today shows the latest weight from when it was saved', async () => {
	const weight = { userId: ann, day: today, source: 'typed' } as const;
	addWeight(db, { ...weight, time: '07:05', kg: 80.5 });
	await use();
	addWeight(db, { ...weight, time: '07:06', kg: 70 });
	await site.set('stopped');
	await reopen();

	await see("You're offline");
	await see('80.5 kg');
	await see('Today, 07:05');
});

test('the message is announced', async () => {
	await use();
	await site.set('stopped');
	await reopen();
	await see("You're offline");

	const status = await page.$$eval('[role="status"]', (all) => all.map((one) => one.textContent));
	expect(status.join()).toContain("You're offline");
});

test('it works when the device has no connection', async () => {
	await use();
	await disconnect();
	await press('a[aria-label="Previous day"]');
	await see("You're offline");
	await see('Food 1');
});

test.each([502, 503, 504, 522, 530])(
	'a proxy that answers %i counts as offline',
	async (status) => {
		await use();
		await site.set(status);
		await reopen();
		await see("You're offline");
		await see('Food 0');
	}
);

test("Macronaut's own errors still show", async () => {
	await use();
	await reopen('/today/entry/made-up');
	await see("That entry doesn't exist.");
	await site.set(500);
	await page.goto(site.origin);
	await see('Bad gateway');
	expect(await text()).not.toContain("You're offline");
});

test('today shows as not saved once midnight has passed', async () => {
	await use();
	await site.set('stopped');
	await reopen('/', (page) =>
		page.evaluateOnNewDocument(() => {
			const Real = Date;
			const DAY = 24 * 60 * 60 * 1000;
			globalThis.Date = class extends Real {
				constructor(...args: []) {
					super(...((args.length ? args : [Real.now() + DAY]) as []));
				}
			} as DateConstructor;
		})
	);

	await see(title(ago(-1), ago(-1)));
	await see("This day isn't saved on this device");
	await see(`Days last updated on ${dayTitle(today, 'short')} at `);
	await press('a[aria-label="Previous day"]');
	await see('Food 0');
});

test('when the server is back, the message goes and new entries show', async () => {
	await use();
	await site.set('stopped');
	await reopen();
	await see("You're offline");

	eat(ann, today, 'Late supper');
	await site.set('up');
	await see('Late supper');
	await vi.waitFor(async () => expect(await text()).not.toContain("You're offline"));
});

test('pages that need the server say so', async () => {
	await use();
	const entry = await page.$eval('details a', (link) => link.getAttribute('href')!);
	await site.set('stopped');
	await reopen();

	await press('nav[aria-label="Main"] a[href^="/add"]');
	await see(
		'Searching, scanning, typing in calories, recipes and creating a food need a connection.'
	);
	// Often and Saved meals are radio buttons.
	expect(await page.$$('main input:not([type="radio"])')).toEqual([]);
	expect(await text()).not.toContain('Create a food');
	await reopen('/meals');
	await see('Creating and changing saved meals needs a connection.');
	expect(await page.$('a[href^="/meals/"]')).toBeNull();
	await reopen('/scan');
	await see('Scanning and looking up barcodes needs a connection.');
	await reopen('/foods');
	await see('Creating and changing foods needs a connection.');
	await reopen('/weight');
	await see('Seeing, adding and correcting weights needs a connection.');
	await reopen('/settings');
	await see('Settings need a connection.');
	await reopen('/settings/two-factor');
	await see('Settings need a connection.');
	await reopen(entry);
	await see('Changing or removing an entry needs a connection.');
});

test('Try again loads the page again', async () => {
	await use();
	await site.set(502);
	for (const [path, title] of [
		['/weight', 'Seeing, adding and correcting weights needs a connection.'],
		['/?day=2020-01-01', "This day isn't saved on this device"]
	]) {
		await reopen(path);
		await see(title);
		site.requests = [];
		await press('main button ::-p-text(Try again)');
		await vi.waitFor(() => expect(site.requests).toContain(`GET ${path}`));
	}
});

test('copying and searching on Today say so too', async () => {
	emptyLogs();
	eat(ann, ago(1), 'Porridge');
	await use();
	await site.set('stopped');
	await reopen();
	await see('Copying needs a connection');
	await page.setViewport({ width: 1200, height: 900 });
	await see('Searching for food needs a connection.');
	expect(await page.$$('main input, main button:not([aria-label*="Show calories"])')).toEqual([]);
});

test('a day is marked complete on Today, and still says so offline, where it cannot change', async () => {
	const MARK = '.mark button';
	await use();
	await press('a[aria-label="Previous day"]');
	await see(title(ago(1)));
	await press(MARK);
	await see('Day complete');
	await reopen(`/?day=${ago(1)}`);
	await see('Day complete');
	await press(MARK);
	await see('Mark day complete');
	await press(MARK);
	await see('Day complete');
	// The device takes its copy just after the page has the answer.
	await vi.waitFor(async () => {
		const days = (await kept()).days?.days as { day: string; markedComplete: boolean }[];
		expect(days.filter((one) => one.markedComplete).map((one) => one.day)).toEqual([ago(1)]);
	}, 20_000);

	await site.set('stopped');
	await reopen(`/?day=${ago(1)}`);
	await see('Day complete');
	await see('Undoing this needs a connection');
	expect(await page.$(MARK)).toBeNull();
	await press('a[aria-label="Next day"]');
	await see(title(today));
	await see('Marking a day complete needs a connection');
	expect(await text()).not.toContain('Day complete');
	expect(await page.$(MARK)).toBeNull();
});
