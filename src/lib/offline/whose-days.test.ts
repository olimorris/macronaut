import { beforeEach, expect, test, vi } from 'vitest';
import { sessions } from '#lib/server/db/schema.ts';
import {
	ann,
	bob,
	db,
	eat,
	kept,
	open,
	page,
	press,
	reopen,
	saved,
	see,
	site,
	startApp,
	takeSessionOf,
	text,
	today,
	use
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

const nothingLeft = async () => {
	expect((await kept()).days).toBeUndefined();
	await site.set('stopped');
	await reopen();
	await see('No days are saved on this device.');
	expect(await text()).not.toContain('Secret');
};

beforeEach(() => eat(ann, today, 'Secret snack'));

test.each(['signOut', 'signOutEverywhere'])('%s removes them', async (action) => {
	await use();
	await open('/settings');
	await press(`form[action="?/${action}"] button`);
	await page.waitForSelector('input[name="login"]');
	await nothingLeft();
});

test('they go even if the page after signing out never loads', async () => {
	await use();
	await open('/settings');
	const next = site.hold('/sign-in');
	await press('form[action="?/signOut"] button');
	await next.answered;
	await site.set('stopped');
	next.release();
	await see("You're offline");
	await nothingLeft();
});

test('a session the server ended removes them, on a page or on a search', async () => {
	await use();
	db.delete(sessions).run();
	await press('a[aria-label="Previous day"]');
	await page.waitForSelector('input[name="login"]');
	expect((await kept()).days).toBeUndefined();

	await use();
	await open('/add');
	db.delete(sessions).run();
	await page.type('main input[type="text"]', 'rice');
	await vi.waitFor(async () => expect((await kept()).days).toBeUndefined());
});

test("an update that's on its way when they sign out isn't saved", async () => {
	await use();
	const update = site.hold('/api/days');
	await open();
	await update.answered;
	await open('/settings');
	await press('form[action="?/signOut"] button');
	await page.waitForSelector('input[name="login"]');

	update.release();
	// Long enough for it to have been saved, which takes a few milliseconds.
	await new Promise((done) => setTimeout(done, 500));
	await nothingLeft();
});

test("after Ann, Bob sees only his own, even if Ann's session was replaced", async () => {
	eat(bob, today, 'Bob bagel');
	await use('Ann');
	await reopen();
	await see('Secret snack');

	// The cookie changes hands with nobody signing out, which the app itself never does.
	await takeSessionOf('Bob');
	const update = site.hold('/api/days');
	// On a busy machine the page can ask twice, and the second answer would arrive first.
	const again = site.hold('/api/days');
	await open();
	await see('Bob bagel');
	await update.answered;
	// Ann's have gone before Bob's arrive.
	expect(await kept()).toMatchObject({ owner: { account: String(bob) } });
	expect((await kept()).days).toBeUndefined();
	update.release();
	again.release();
	await saved();

	await site.set('stopped');
	await reopen();
	await see('Bob bagel');
	expect(await text()).not.toContain('Secret');
});

test('signing out and in as someone else shows only theirs', async () => {
	eat(bob, today, 'Bob bagel');
	await use('Ann');
	await open('/settings');
	await press('form[action="?/signOut"] button');
	await page.waitForSelector('input[name="login"]');
	await use('Bob');
	await site.set('stopped');
	await reopen();
	await see('Bob bagel');
	expect(await text()).not.toContain('Secret');
});
