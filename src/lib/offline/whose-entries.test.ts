import { expect, test, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { changeUsername } from '#lib/server/auth/accounts.ts';
import { createdFoods, sessions } from '#lib/server/db/schema.ts';
import { saveMeal } from '#lib/server/meals/index.ts';
import {
	ago,
	allSent,
	ann,
	bob,
	db,
	eatOften,
	onServer,
	open,
	page,
	press,
	queued,
	reopen,
	see,
	seeNothingLogged,
	signIn,
	site,
	startApp,
	takeSessionOf,
	text,
	today,
	use
} from './testing.ts';

/** Entries that are refused, and entries whose owner isn't the one signed in. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const gone = (words: string) =>
	vi.waitFor(async () => expect(await text()).not.toContain(words), SOON);
/** Waits for this many foods to say that they're waiting. */
const seeWaiting = (count: number) =>
	vi.waitFor(
		async () => expect((await text()).split('Waiting to send')).toHaveLength(count + 1),
		SOON
	);
const stored = (entries: object[], day = today, userId = ann) =>
	vi.waitFor(() => expect(onServer(userId, day)).toMatchObject(entries), SOON);

/** Goes from Add food to Today, once something has been added. */
async function toToday() {
	await see('Added ');
	await press('header a[aria-label="Close"]');
}

/** Signs Ann in, and adds foods with the server stopped. It's left stopped. */
async function waitWith(names: string[], day = today) {
	await use();
	await site.set('stopped');
	for (const name of names) {
		await open(`/add?meal=breakfast&day=${day}`);
		await press(`button[aria-label="Add ${name}"]`);
		await toToday();
		await see('Waiting to send');
	}
}

const hide = (foodId: number) =>
	db.update(createdFoods).set({ deletedAt: new Date() }).where(eq(createdFoods.id, foodId)).run();

test('a refused entry stays with the reason, others send, and it can be saved as typed', async () => {
	const secret = eatOften(ann, 'Flat white');
	eatOften(ann, 'Croissant');
	await waitWith(['Flat white', 'Croissant'], ago(1));
	hide(secret);
	await site.set('up');
	await stored([{ name: 'Croissant' }], ago(1));

	await reopen();
	await see("1 entry couldn't be saved on");
	await page.evaluate(() =>
		[...document.querySelectorAll('a')]
			.find((link) => link.textContent!.includes("couldn't be saved"))!
			.click()
	);
	await see("This food doesn't exist any more.");
	await press('button[aria-label="Send again, Flat white"]');

	await stored(
		[
			{ name: 'Croissant' },
			{ name: 'Flat white', amount: 200, calories: 100, createdFoodId: null }
		],
		ago(1)
	);
	await gone("Couldn't be saved");
	await allSent();
});

/** Rewrites what's waiting as a version of the app from before alcohol and caffeine saved it. */
const asOlderVersion = () =>
	page.evaluate(
		() =>
			new Promise<void>((done) => {
				const opening = indexedDB.open('macronaut-waiting');
				opening.onsuccess = () => {
					const transaction = opening.result.transaction('entries', 'readwrite');
					const store = transaction.objectStore('entries');
					const all = store.getAll();
					all.onsuccess = () => {
						for (const entry of all.result) {
							delete entry.values.alcohol;
							delete entry.values.caffeine;
							store.put(entry);
						}
					};
					transaction.oncomplete = () => {
						opening.result.close();
						done();
					};
				};
			})
	);

test('entries an older version left waiting show, can be changed if refused, and send', async () => {
	const secret = eatOften(ann, 'Flat white');
	saveMeal(db, ann, {
		name: 'Usual',
		items: [
			{
				...{ kind: 'typed', name: 'Muffin', amount: null, amountUnit: null, isEstimate: false },
				...{ calories: 300, protein: 4, carbs: null, fat: null, saturatedFat: null },
				...{ sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null }
			}
		]
	});
	await waitWith(['Flat white']);
	await open('/meals?meal=breakfast');
	await press('button[aria-label="Add Usual"]');
	await seeWaiting(2);
	await asOlderVersion();
	expect((await queued()).every(({ values }) => !('alcohol' in values))).toBe(true);
	await reopen();
	await seeWaiting(2);
	await page.$eval('details.others', (details) => ((details as HTMLDetailsElement).open = true));
	expect((await text()).replace(/\s+/g, ' ')).toMatch(/Alcohol 0 ?\+ or more g/);
	expect(await text()).not.toContain('NaN');

	hide(secret);
	await site.set('up');
	await reopen();
	await see("This food doesn't exist any more.");
	await stored([{ name: 'Muffin', calories: 300, alcohol: null, caffeine: null }]);
	await press('a.food ::-p-text(Flat white)');
	await page.waitForSelector('form input[inputmode="decimal"]');
	await page.$eval('form input[inputmode="decimal"]', (input) => {
		(input as HTMLInputElement).value = '100';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await press('button[type="submit"]');
	await press('button[aria-label="Send again, Flat white"]');

	await stored([
		{ name: 'Muffin' },
		{ name: 'Flat white', amount: 100, calories: 50, alcohol: null, caffeine: null }
	]);
	await gone("Couldn't be saved");
	await allSent();
});

test('a refused entry can be discarded', async () => {
	const food = eatOften(ann, 'Flat white');
	await waitWith(['Flat white']);
	hide(food);
	await site.set('up');
	await see("Couldn't be saved");
	await see("Flat white couldn't be saved");
	await press('button[aria-label="Discard Flat white"]');
	await gone("couldn't be saved");
	await seeNothingLogged();
	expect(await queued()).toEqual([]);
	expect(onServer(ann)).toEqual([]);
});

test("an error or a proxy's page isn't a refusal", async () => {
	eatOften(ann, 'Flat white');
	await use();
	await open('/add?meal=breakfast');
	await site.set(500);
	await press('button[aria-label="Add Flat white"]');
	await vi.waitFor(async () => expect(await queued()).toMatchObject([{ state: 'waiting' }]), SOON);
	await site.set('up');
	await reopen();
	await stored([{ name: 'Flat white' }]);
	// A send still on its way would store it again, after the next test has emptied the log.
	await allSent();
});

test('entries survive the session ending, and send after signing in again', async () => {
	eatOften(ann, 'Flat white');
	await waitWith(['Flat white']);
	db.delete(sessions).run();
	await site.set('up');
	await page.waitForSelector('input[name="login"]', { timeout: 20_000 });
	expect(await queued()).toHaveLength(1);
	expect(onServer(ann)).toEqual([]);

	await signIn('Ann');
	await stored([{ name: 'Flat white' }]);
	await allSent();
});

test('entries that waited while their owner changed their username send to the same account', async () => {
	eatOften(ann, 'Flat white');
	await waitWith(['Flat white']);
	expect(changeUsername(db, ann, 'Beth')).toBeUndefined();
	try {
		await site.set('up');
		await reopen();
		await stored([{ name: 'Flat white' }]);
		await allSent();
	} finally {
		changeUsername(db, ann, 'Ann');
	}
});

test("someone else never sees or stores them, and they're sent once their owner is back", async () => {
	eatOften(ann, 'Flat white');
	await waitWith(['Flat white']);
	await site.set('up');
	// Before the open page can send it.
	await page.goto('about:blank');
	await takeSessionOf('Bob');
	await open();
	await seeNothingLogged();
	await page.waitForNetworkIdle({ idleTime: 500 }).catch(() => {});
	expect(await text()).not.toContain('Flat white');
	expect(await text()).not.toMatch(/waiting to send/i);
	expect(onServer(bob)).toEqual([]);
	await site.set('stopped');
	await reopen();
	await see("You're offline");
	expect(await text()).not.toContain('Flat white');
	expect(await queued()).toMatchObject([{ account: String(ann), state: 'waiting' }]);

	await site.set('up');
	await takeSessionOf('Ann');
	await reopen();
	await stored([{ name: 'Flat white' }]);
	await allSent();
	expect(onServer(bob)).toEqual([]);
});

test('a page left open while the account changes keeps the entry for whoever added it', async () => {
	eatOften(ann, 'Flat white');
	await use();
	await open('/add?meal=breakfast');
	await takeSessionOf('Bob');
	await press('button[aria-label="Add Flat white"]');
	await toToday();

	await seeNothingLogged();
	expect(await text()).not.toContain('Flat white');
	expect(await queued()).toMatchObject([{ account: String(ann), state: 'waiting' }]);
	expect([onServer(ann), onServer(bob)]).toEqual([[], []]);
});

test.each(['signOut', 'signOutEverywhere'])(
	'%s says how many entries would be lost, and only loses them if told to',
	async (action) => {
		const food = eatOften(ann, 'Flat white');
		await waitWith(['Flat white']);
		// Refused, so that it can't be sent first.
		hide(food);
		await site.set('up');
		await see("Couldn't be saved");
		await open('/settings');
		await press(`form[action="?/${action}"] button`);
		await see("1 entry on this device hasn't been sent.");
		await press('[role="alert"] button:last-child');
		await gone("hasn't been sent");
		expect(await queued()).toHaveLength(1);
		expect(db.select().from(sessions).all()).toHaveLength(1);

		await press(`form[action="?/${action}"] button`);
		await press('[role="alert"] button');
		await page.waitForSelector('input[name="login"]');
		expect(await queued()).toEqual([]);
	}
);
