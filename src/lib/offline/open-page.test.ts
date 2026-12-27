import { expect, test, vi } from 'vitest';
import { allWeights } from '#lib/server/weight/weights.ts';
import {
	ago,
	ann,
	db,
	eat,
	onServer,
	open,
	page,
	press,
	reopen,
	see,
	site,
	startApp,
	text,
	today,
	use
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
startApp();

test('a server that never answers counts as offline', async () => {
	eat(ann, today, 'Food 0');
	eat(ann, ago(1), 'Food 1');
	await use();
	await site.set('silent');
	const started = Date.now();
	await reopen();
	await see('Food 0');
	expect(Date.now() - started).toBeLessThan(14_000);

	await press('a[aria-label="Previous day"]');
	await see('Food 1');
});

/* The rest lose the connection while a page is open. */

const valueOf = (field: string) => page.$eval(field, (input) => (input as HTMLInputElement).value);

test('targets that fail to save say so, and stay as typed', async () => {
	await use();
	await open('/settings');
	await site.set('stopped');
	await page.type('input[name="fat"]', '77');
	await press('form[action="?/targets"] button');

	await see("That wasn't saved.");
	await see("You're offline");
	expect(await valueOf('input[name="fat"]')).toBe('77');

	// Coming back mustn't take it away either.
	await site.set('up');
	await vi.waitFor(async () => expect(await text()).not.toContain("You're offline"), 15_000);
	expect(await valueOf('input[name="fat"]')).toBe('77');
});

test('the main number goes back to the saved one', async () => {
	await use();
	await open('/settings');
	await site.set(502);
	await press('input[value="eaten"]');

	await see("That wasn't saved.");
	await page.waitForSelector('input[value="left"]:checked');
});

test('a changed entry stays as typed', async () => {
	eat(ann, today, 'Toast');
	await use();
	await open(await page.$eval('details a', (link) => link.getAttribute('href')!));
	await site.set('stopped');
	await page.type('input[name="sugar"]', '3');
	await press('form[action="?/save"] button');

	await see("That wasn't saved.");
	expect(await valueOf('input[name="sugar"]')).toBe('3');
});

test('a weight stays as typed until it is saved, and then the form starts again at now', async () => {
	await use();
	await open('/weight');
	await press('.empty button');
	await page.type('dialog input[name="weight"]', '80.5');
	await page.$eval('dialog input[name="day"]', (input) => {
		(input as HTMLInputElement).value = '2026-01-05';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await site.set('stopped');
	await press('dialog form button[type="submit"]');
	await see("That wasn't saved.");
	await site.set('up');
	await vi.waitFor(async () => expect(await text()).not.toContain("You're offline"), 15_000);
	expect(await valueOf('dialog input[name="weight"]')).toBe('80.5');
	expect(await valueOf('dialog input[name="day"]')).toBe('2026-01-05');

	await press('dialog form button[type="submit"]');
	await see('Weight saved.');
	expect(allWeights(db, ann)).toMatchObject([{ kg: 80.5, day: '2026-01-05' }]);
	await page.waitForSelector('dialog[open]', { hidden: true });
	await press('.add button');
	await vi.waitFor(async () => expect(await valueOf('dialog input[name="day"]')).toBe(today));
	expect(await valueOf('dialog input[name="weight"]')).toBe('80.5');
});

test('typed-in calories stay after a failed add', async () => {
	await use();
	await open('/add');
	await press('.other-ways button');
	await site.set('stopped');
	await page.type('form input[inputmode="decimal"]', '321');
	await press('form button[type="submit"]');

	await see("Couldn't save.");
	expect(await valueOf('form input[inputmode="decimal"]')).toBe('321');
});

test('a saved meal added as the connection drops waits on the device', async () => {
	await use();
	await open('/meals/new');
	await press('.ways button:last-child');
	await page.waitForSelector('form input[inputmode="decimal"]');
	await page.type('form input[inputmode="decimal"]', '300');
	await press('form button[type="submit"]');
	await page.waitForSelector('input[name="name"]');
	await page.type('input[name="name"]', 'Usual breakfast');
	await press('button[form="meal"]');
	await see('Usual breakfast');
	await open('/add?meal=breakfast');
	await press('::-p-aria([name="Saved meals"][role="radio"])');
	await page.waitForSelector('button[aria-label="Add Usual breakfast"]');
	await site.set(502);
	await press('button[aria-label="Add Usual breakfast"]');
	await see('Added Usual breakfast to breakfast');
	await press('header a[aria-label="Close"]');

	await see('1 waiting to send');
	await see("You're offline");
	expect(onServer(ann)).toEqual([]);

	await site.set('up');
	await vi.waitFor(() => expect(onServer(ann)).toMatchObject([{ calories: 300 }]), 20_000);
	await vi.waitFor(async () => expect(await text()).not.toContain('waiting to send'), 20_000);
});
