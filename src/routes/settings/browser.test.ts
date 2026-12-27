import { Secret, TOTP } from 'otpauth';
import { beforeEach, expect, test, vi } from 'vitest';
import { PASSWORD } from '#lib/server/auth/testing.ts';
import { authenticators, invites, recoveryCodes, users } from '#lib/server/db/schema.ts';
import {
	ann,
	db,
	open,
	page,
	press,
	see,
	signIn,
	site,
	startApp,
	text
} from '#lib/offline/testing.ts';

/** What only a browser can show: copying, choices that go back, and the pages' layouts. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

startApp();

beforeEach(async () => {
	for (const table of [authenticators, recoveryCodes, invites]) db.delete(table).run();
	db.update(users).set({ role: 'admin', weightUnit: 'kg' }).run();
	await signIn('Ann');
});

/** Replaces the clipboard, as a browser's own can't be used without its permission. */
const stubClipboard = (allowed: boolean) =>
	page.evaluate((allowed) => {
		const writeText = async (text: string) => {
			if (!allowed) throw new DOMException('Refused', 'NotAllowedError');
			(window as unknown as { copied: string }).copied = text;
		};
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
	}, allowed);
const copied = () => page.evaluate(() => (window as unknown as { copied: string }).copied);
const selected = () => page.evaluate(() => getSelection()!.toString());
const REFUSED = "Your browser didn't allow copying.";

const CODE = /[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}/g;

/** Starts setup on the page. Returns the key. */
async function startSetup() {
	await open('/settings/two-factor');
	await press('main form button');
	await see('Scan this with your authenticator app');
	return db.select().from(authenticators).get()!.key;
}

/** Finishes setup, with the code an authenticator app would show. Returns the recovery codes. */
async function finishSetup(key: string) {
	const code = new TOTP({ secret: Secret.fromBase32(key) }).generate();
	await page.type('input[name="code"]', code);
	await press('main form button');
	await see('Copy all');
	return (await text()).match(CODE)!;
}

test('the key and recovery codes copy in full, or are selected if the browser refuses', async () => {
	const key = await startSetup();
	await stubClipboard(true);
	await press('button[aria-label="Copy the key"]');
	await see('Copied.');
	expect(await copied()).toBe(key);
	await stubClipboard(false);
	await press('button[aria-label="Copy the key"]');
	await see(REFUSED);
	expect((await selected()).replace(/\s/g, '')).toBe(key);

	const codes = await finishSetup(key);
	expect(codes).toHaveLength(10);
	const cutOff = await page.$$eval('main li', (items) =>
		items.filter((item) => item.scrollWidth > item.clientWidth).map((item) => item.textContent)
	);
	expect(cutOff).toEqual([]);

	await press('main button ::-p-text(Copy all)');
	await see(REFUSED);
	expect((await selected()).match(CODE)).toEqual(codes);
	await stubClipboard(true);
	await press('main button ::-p-text(Copy all)');
	await see('Copied.');
	expect(await copied()).toBe(codes.join('\n'));

	await open('/settings/two-factor');
	await see('You have 10 unused recovery codes.');
	expect((await text()).match(CODE)).toBeNull();
});

test('a recovery code turns two-factor off', async () => {
	const [code] = await finishSetup(await startSetup());

	await press('a[href="/settings/two-factor/turn-off"]');
	await page.waitForSelector('input[name="password"]');
	await page.type('input[name="password"]', PASSWORD);
	await press('main button ::-p-text(Use a recovery code)');
	await see('One of the codes you saved');
	await page.type('input[name="code"]', code);
	await press('main form button[type="submit"]');

	await see('Devices already signed in stay signed in.');
	expect(db.select().from(authenticators).all()).toEqual([]);
});

test('a new invite link is selected if the browser refuses to copy it', async () => {
	await open('/settings/people');
	await press('form[action="?/invite"] button');
	await see('Your new invite link');
	const shown = () => page.$eval('pre', (pre) => pre.innerText);
	const link = await shown();
	await vi.waitFor(async () =>
		expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(
			'Your new invite link'
		)
	);

	await stubClipboard(false);
	await press('main button ::-p-text(Copy link)');
	await see(REFUSED);
	expect(await selected()).toBe(link);

	await press('form[action="?/invite"] button');
	await vi.waitFor(async () => expect(await shown()).not.toBe(link));
	expect(db.select().from(invites).all()).toHaveLength(2);
	expect(await text()).not.toContain(REFUSED);
});

test('the weight unit saves when tapped, and goes back if the server cannot be reached', async () => {
	const saved = () =>
		db
			.select()
			.from(users)
			.all()
			.find(({ id }) => id === ann)?.weightUnit;
	await open('/settings');
	await press('input[value="st"]');
	await vi.waitFor(() => expect(saved()).toBe('st'));

	await site.set(502);
	await press('input[value="lb"]');
	await see("That wasn't saved.");
	await page.waitForSelector('input[value="st"]:checked');
	expect(saved()).toBe('st');
});

test('Settings is one column on a phone and folded, and two on desktop', async () => {
	const session = await page.createCDPSession();
	await open('/settings');
	const layouts = [
		{ width: 390, height: 844, insets: { top: 47, bottom: 34 } },
		{ width: 466, height: 678, insets: { right: 84 }, layout: 'column' },
		{ width: 951, height: 669, insets: { right: 84 }, layout: 'split' },
		{ width: 669, height: 869, insets: { top: 47, bottom: 34 }, layout: 'upright' },
		{ width: 1280, height: 800, insets: {} }
	];
	for (const { width, height, insets, layout } of layouts) {
		await page.setViewport({ width, height, isMobile: true, hasTouch: true });
		await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
		await page.waitForFunction(
			(layout) => document.documentElement.dataset.layout === layout,
			{},
			layout
		);
		const { lefts, tops, right, wide } = await page.evaluate(() => {
			const groups = [...document.querySelectorAll('.groups > *')].map((group) =>
				group.getBoundingClientRect()
			);
			return {
				lefts: groups.map((group) => group.left),
				tops: groups.map((group) => group.top),
				right: Math.max(...groups.map((group) => group.right)),
				wide: document.documentElement.scrollWidth
			};
		});
		const at = `at ${width}`;
		expect(wide, at).toBeLessThanOrEqual(width);
		if (width < 1280) {
			expect(new Set(lefts).size, at).toBe(1);
			expect(tops, at).toEqual(tops.toSorted((a, b) => a - b));
			const limit = layout === 'split' ? width / 2 : width - (insets.right ?? 0);
			expect(right, at).toBeLessThanOrEqual(limit);
		} else {
			const [targets, choices, pages, account] = lefts;
			expect([pages, account]).toEqual([targets, choices]);
			expect(choices).toBeGreaterThan(targets);
			expect(tops[0]).toBe(tops[1]);
		}
	}
});
