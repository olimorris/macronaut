import { eq } from 'drizzle-orm';
import { beforeEach, expect, test, vi } from 'vitest';
import { createdFoods, users } from '#lib/server/db/schema.ts';
import {
	ago,
	allSent,
	ann,
	db,
	eatOften,
	onServer,
	open,
	page,
	press,
	queued,
	reopen,
	see,
	site,
	startApp,
	text,
	use
} from './testing.ts';

/** Adding and changing food with ounces on, where only a browser can show what's saved. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const AMOUNT = 'form input[inputmode="decimal"]';

beforeEach(() => {
	db.update(users).set({ foodUnit: 'oz' }).run();
});

const amounts = () => onServer(ann).map(({ amount }) => amount);
const typeAmount = async (value: string) => {
	await page.waitForSelector(AMOUNT);
	await page.$eval(
		AMOUNT,
		(input, value) => {
			(input as HTMLInputElement).value = value;
			input.dispatchEvent(new Event('input', { bubbles: true }));
		},
		value
	);
};
const value = () => page.$eval(AMOUNT, (input) => (input as HTMLInputElement).value);

test('+, the panel and its chips save the exact ml, and typed fl oz are not rounded', async () => {
	eatOften(ann, 'Flat white');
	await use();

	await open('/add?meal=breakfast');
	await see('6.8 fl oz');
	await press('button[aria-label="Add Flat white"]');
	await vi.waitFor(() => expect(amounts()).toEqual([200]), SOON);

	const pick = async () => {
		await open('/add?meal=breakfast');
		await press('li ::-p-text(Flat white)');
		await page.waitForSelector(AMOUNT);
	};
	// It opens on the last amount.
	await pick();
	expect(await value()).toBe('6.76');
	await press('dialog button[type="submit"]');
	await vi.waitFor(() => expect(amounts()).toEqual([200, 200]), SOON);

	await pick();
	await press('dialog ::-p-text(3.4 fl oz)');
	await press('dialog button[type="submit"]');
	await vi.waitFor(() => expect(amounts()).toEqual([200, 200, 100]), SOON);

	await pick();
	await typeAmount('8');
	await press('dialog button[type="submit"]');
	await vi.waitFor(() => expect(amounts()).toEqual([200, 200, 100, 236.588]), SOON);
	await allSent();
});

test('offline, a waiting entry is in fl oz, and keeps its amount unless it is typed over', async () => {
	const food = eatOften(ann, 'Flat white');
	await use();
	await site.set('stopped');
	await open('/add?meal=breakfast');
	await see('6.8 fl oz');
	await press('button[aria-label="Add Flat white"]');
	await vi.waitFor(async () => expect(await queued()).toHaveLength(1), SOON);

	// Refused, so that its amount can be changed.
	db.update(createdFoods).set({ deletedAt: new Date() }).where(eq(createdFoods.id, food)).run();
	await site.set('up');
	await reopen();
	await see("Couldn't be saved");
	await site.set('stopped');

	const change = async () => {
		await reopen();
		await press('a.food ::-p-text(Flat white)');
		await page.waitForSelector(AMOUNT);
	};
	await change();
	expect(await value()).toBe('6.76');
	expect(await text()).toContain('fl oz');
	await press('button[type="submit"]');
	await see("Couldn't be saved");
	expect(await queued()).toMatchObject([{ values: { amount: 200 } }]);

	await change();
	await typeAmount('8');
	await press('button[type="submit"]');
	await vi.waitFor(
		async () => expect(await queued()).toMatchObject([{ values: { amount: 236.588 } }]),
		SOON
	);
});

test('days kept by an older version of the app show in grams', async () => {
	eatOften(ann, 'Flat white');
	await use();
	const day = `/?day=${ago(2)}`;
	await open(day);
	await see('6.8 fl oz');
	// As an older version kept them, with no unit.
	await page.evaluate(
		() =>
			new Promise<void>((done) => {
				const opening = indexedDB.open('macronaut-offline');
				opening.onsuccess = () => {
					const transaction = opening.result.transaction('offline', 'readwrite');
					const store = transaction.objectStore('offline');
					const request = store.get('days');
					request.onsuccess = () => {
						for (const day of request.result.days) delete day.foodUnit;
						store.put(request.result, 'days');
					};
					transaction.oncomplete = () => {
						opening.result.close();
						done();
					};
				};
			})
	);

	await site.set('stopped');
	await reopen(day);
	await see('200 ml');
	expect(await text()).not.toContain('fl oz');
});
