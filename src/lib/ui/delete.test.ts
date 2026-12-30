/** Deleting a food and putting it back, saved or waiting to send, in real Chrome. */
import { describe, expect, test, vi } from 'vitest';
import {
	ago,
	allSent,
	ann,
	db,
	eatOften,
	open,
	page,
	press,
	queued,
	reloaded,
	reopen,
	see,
	site,
	startApp,
	text,
	today,
	use
} from '#lib/offline/testing.ts';
import { createdFoods } from '#lib/server/db/schema.ts';
import {
	food,
	listed,
	removals,
	seeClosed,
	seeListed,
	soon,
	stored,
	swipe,
	total
} from './testing/swipe.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

describe('a saved food', () => {
	test('removed on its own screen with the keyboard goes back to its day, with Undo', async () => {
		for (const name of ['Toast', 'Eggs', 'Jam']) food(name, 'lunch', ago(2));
		await use();
		await open(`/?day=${ago(2)}`);
		await page.$$eval('a.food', (all) => all[1].click());
		await page.waitForSelector('form[action="?/remove"] button');
		await page.focus('form[action="?/remove"] button');
		await page.keyboard.press('Enter');

		await see('Deleted Eggs');
		expect(new URL(page.url()).search).toBe(`?day=${ago(2)}`);
		await seeListed('Toast', 'Jam');
		await press('button.undo');
		await seeListed('Toast', 'Eggs', 'Jam');
		expect(stored(ago(2))).toEqual(['Toast', 'Eggs', 'Jam']);
	});

	test('comes back if the server cannot be reached, and then needs a connection', async () => {
		food('Toast');
		await use();
		await site.set('stopped');
		await swipe('Toast', -240);
		await see("Couldn't delete Toast. Check your connection, then try again.");
		expect(await listed()).toEqual(['Toast']);
		expect(await total()).toBe('100');

		site.requests = [];
		await swipe('Toast', -240);
		await see('Deleting this needs a connection');
		await seeClosed();
		expect(await listed()).toEqual(['Toast']);
		expect(removals()).toEqual([]);
		expect(stored()).toEqual(['Toast']);
	});

	test('can only be put back with a connection, and can be once it returns', async () => {
		food('Toast');
		await use();
		const reload = reloaded();
		await swipe('Toast', -240);
		await see('Deleted Toast');
		await soon(() => expect(stored()).toEqual([]));
		await page.focus('button.undo');
		// Cut off before this, the page would go offline and take Undo away as it's pressed.
		await reload;
		await site.set('stopped');
		await press('button.undo');
		await see("Couldn't undo. Check your connection, then try again. Undo needs a connection.");
		expect(await page.$('button.undo')).toBeNull();

		await site.set('up');
		await page.waitForSelector('button.undo');
		await press('button.undo');
		await seeListed('Toast');
		expect(stored()).toEqual(['Toast']);
	});
});

describe('a food waiting to send', () => {
	/** Adds an often-logged food at breakfast, then goes to Today. */
	async function add(name: string) {
		await open('/add?meal=breakfast');
		await press(`button[aria-label="Add ${name}"]`);
		await see(`Added ${name}`);
		await press('header a[aria-label="Close"]');
		await page.waitForSelector('[data-meal]');
	}
	const states = async () => (await queued()).map(({ state }) => state);

	test('is swiped away and put back in its place, still waiting, all offline', async () => {
		food('Toast');
		for (const name of ['Rye', 'Kefir', 'Muesli']) eatOften(ann, name);
		await use();
		await site.set('stopped');
		for (const name of ['Rye', 'Kefir', 'Muesli']) await add(name);
		// It starts under the bottom bar.
		await page.$eval('[data-meal="lunch"]', (lunch) => lunch.scrollIntoView({ block: 'center' }));
		await swipe('Kefir', -240);
		await see('Deleted Kefir');
		await seeListed('Toast', 'Rye', 'Muesli');
		expect(await queued()).toHaveLength(2);

		await press('button.undo');
		await seeListed('Toast', 'Rye', 'Kefir', 'Muesli');
		expect(await states()).toEqual(['waiting', 'waiting', 'waiting']);
		await reopen();
		await seeListed('Toast', 'Rye', 'Kefir', 'Muesli');

		await site.set('up');
		await soon(() => expect(stored()).toEqual(['Toast', 'Rye', 'Kefir', 'Muesli']));
		await allSent();
	});

	test('can be put back when it was all there was on a day that is not saved', async () => {
		eatOften(ann, 'Rye');
		await use();
		await site.set('stopped');
		const day = ago(10);
		await open(`/add?meal=breakfast&day=${day}`);
		await press('button[aria-label="Add Rye"]');
		await see('Added Rye');
		await open(`/?day=${day}`);
		await seeListed('Rye');
		await swipe('Rye', -240);
		await see('Deleted Rye');
		await seeListed();
		expect(await queued()).toEqual([]);

		await press('button.undo');
		await seeListed('Rye');
		expect(await queued()).toMatchObject([{ day, state: 'waiting' }]);

		// Without Undo, the page says that it can't be loaded once the message goes.
		await swipe('Rye', -240);
		await see('Deleted Rye');
		await see("This day isn't saved on this device. You need a connection to see it.");
		expect(await text()).not.toContain('Deleted Rye');
	});

	test('keeps its place if the others were sent before Undo', async () => {
		for (const name of ['Rye', 'Kefir', 'Muesli']) eatOften(ann, name);
		await use();
		await site.set('stopped');
		for (const name of ['Rye', 'Kefir', 'Muesli']) await add(name);
		// From its own screen, which doesn't list the others.
		await page.$$eval('a.food', (all) => all[1].click());
		await see('Waiting to send.');
		await press('.screen button.delete');
		await see('Deleted Kefir');
		// Has the focus, so that it stays.
		await page.focus('button.undo');
		await site.set('up');
		await soon(() => expect(stored()).toEqual(['Rye', 'Muesli']));

		await press('button.undo');
		await soon(() => expect(stored()).toEqual(['Rye', 'Kefir', 'Muesli']));
		await seeListed('Rye', 'Kefir', 'Muesli');
		await allSent();
	});

	test('shows once it is sent, when it is put back just as the server returns', async () => {
		for (const name of ['Rye', 'Kefir', 'Muesli']) eatOften(ann, name);
		await use();
		await site.set('stopped');
		for (const name of ['Rye', 'Kefir', 'Muesli']) await add(name);
		await page.$$eval('a.food', (all) => all[1].click());
		await see('Waiting to send.');
		await press('.screen button.delete');
		await see('Deleted Kefir');
		await page.focus('button.undo');
		await site.set('up');
		await soon(() => expect(stored()).toEqual(['Rye', 'Muesli']));
		await allSent();

		// A page that's waiting for the next one can't be asked anything, so another tab watches it.
		const tab = await page.browserContext().newPage({ background: true });
		await tab.goto(`${site.origin}/health`);
		// Holds Kefir back before it's sent, and Today's page once the server has made it.
		const sending = site.hold('/health');
		const reopened = site.hold(`/?day=${today}`);
		await press('button.undo');
		await reopened.answered;
		expect(stored()).toEqual(['Rye', 'Muesli']);
		sending.release();
		await soon(() => expect(stored()).toEqual(['Rye', 'Kefir', 'Muesli']));
		// Free once the page that sent Kefir has done all it will with the answer.
		await tab.evaluate(() => navigator.locks.request('macronaut-send', () => {}));
		reopened.release();

		await seeListed('Rye', 'Kefir', 'Muesli');
		// The page that arrives sends Kefir again, which the next test mustn't get.
		await allSent();
		expect(stored()).toEqual(['Rye', 'Kefir', 'Muesli']);
	});

	test('that was refused comes back with its reason, with or without a connection', async () => {
		eatOften(ann, 'Flat white');
		await use();
		await site.set('stopped');
		await add('Flat white');
		db.update(createdFoods).set({ deletedAt: new Date() }).run();
		await site.set('up');
		await see("This food doesn't exist any more.");

		for (const mode of ['up', 'stopped'] as const) {
			await site.set(mode);
			// The same as swiping it.
			if (mode === 'up') await press('button[aria-label="Discard Flat white"]');
			else await swipe('Flat white', -240);
			await see('Deleted Flat white');
			await seeListed();
			expect(await queued()).toEqual([]);
			await press('button.undo');
			await see("This food doesn't exist any more.");
			expect(await queued()).toMatchObject([
				{ state: 'refused', problem: { message: "This food doesn't exist any more." } }
			]);
		}
	});

	/** Adds a food that the server stores, and loses the answer. */
	async function loseTheAnswer(name: string) {
		await open('/add?meal=breakfast');
		const answer = site.hold('/api/entries');
		await press(`button[aria-label="Add ${name}"]`);
		await answer.answered;
		await site.set('stopped');
		answer.release();
		await see(`Added ${name}`);
		await press('header a[aria-label="Close"]');
		await see('Waiting to send');
		expect(stored()).toEqual([name]);
	}

	test.each([true, false])(
		'that the server may have ends up there once with Undo, and not without: %s',
		async (undo) => {
			eatOften(ann, 'Mocha');
			await use();
			await loseTheAnswer('Mocha');
			await swipe('Mocha', -240);
			await see('Deleted Mocha');
			expect(await states()).toEqual(['removing']);
			if (undo) {
				await press('button.undo');
				await seeListed('Mocha');
			}

			await site.set('up');
			await soon(async () => expect(await states()).not.toContain(undo ? 'waiting' : 'removing'));
			expect(stored()).toEqual(undo ? ['Mocha'] : []);
			await reopen();
			await seeListed(...(undo ? ['Mocha'] : []));
		}
	);

	test('deleted and put back while it is being sent ends up there once', async () => {
		eatOften(ann, 'Cocoa');
		await use();
		await open('/add?meal=breakfast');
		const answer = site.hold('/api/entries');
		await press('button[aria-label="Add Cocoa"]');
		await answer.answered;
		await see('Added Cocoa');
		await press('header a[aria-label="Close"]');
		await page.waitForSelector('a.food');
		await swipe('Cocoa', -240);
		await see('Deleted Cocoa');
		await press('button.undo');
		await seeListed('Cocoa');
		answer.release();

		await soon(async () => expect(await states()).not.toContain('waiting'));
		await reopen();
		await seeListed('Cocoa');
		expect(stored()).toEqual(['Cocoa']);
	});

	test('put back while the server is deleting it, or after, is sent again', async () => {
		eatOften(ann, 'Latte');
		await use();
		await loseTheAnswer('Latte');
		await swipe('Latte', -240);
		await see('Deleted Latte');
		await page.focus('button.undo');
		const removing = site.hold('/api/entries');
		await site.set('up');
		await removing.answered;
		expect(stored()).toEqual([]);
		await press('button.undo');
		await seeListed('Latte');
		removing.release();
		await soon(() => expect(stored()).toEqual(['Latte']));
		await soon(async () => expect(await states()).not.toContain('waiting'));

		await reopen();
		await seeListed('Latte');
		expect(stored()).toEqual(['Latte']);
	});
});
