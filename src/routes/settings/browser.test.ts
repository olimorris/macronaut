import { eq, notInArray } from 'drizzle-orm';
import { Secret, TOTP } from 'otpauth';
import type { CDPSession } from 'puppeteer-core';
import { beforeEach, expect, test, vi } from 'vitest';
import { changeUsername } from '#lib/server/auth/accounts.ts';
import { PASSWORD } from '#lib/server/auth/testing.ts';
import { authenticators, invites, recoveryCodes, users } from '#lib/server/db/schema.ts';
import { createInvite } from '#lib/server/invites/index.ts';
import {
	ann,
	bob,
	db,
	open,
	page,
	press,
	reloaded,
	see,
	signIn,
	site,
	startApp,
	text
} from '#lib/offline/testing.ts';

/** What only a browser can show: copying, choices that go back, and the pages' layouts. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const COMMIT = 'a7e03b1c9d2f4e6a8b0c1d3e5f7a9b1c3d5e7f90';

// The copy that's built has no `.git`, so it's given a commit.
startApp([
	['vite.config.ts', 'JSON.stringify(readCommit())', JSON.stringify(JSON.stringify(COMMIT))]
]);

beforeEach(async () => {
	for (const table of [authenticators, recoveryCodes, invites]) db.delete(table).run();
	changeUsername(db, ann, 'Ann');
	db.update(users)
		.set({ role: 'admin', weightUnit: 'kg', mainNumber: 'left', country: 'uk', foodUnit: null })
		.run();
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
	await page.type('input[name="password"]', PASSWORD);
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
	const reload = reloaded('/settings');
	await press('input[value="st"]');
	await vi.waitFor(() => expect(saved()).toBe('st'));
	// So that the page is up to date before it's cut off. The next test covers when it isn't.
	await reload;

	await site.set(502);
	await press('input[value="lb"]');
	await see("That wasn't saved.");
	await page.waitForSelector('input[value="st"]:checked');
	expect(saved()).toBe('st');
});

test('the country saves when tapped, and goes back if the server cannot be reached', async () => {
	const saved = () =>
		db
			.select()
			.from(users)
			.all()
			.find(({ id }) => id === ann)?.country;
	await open('/settings');
	const reload = reloaded('/settings');
	await press('input[value="us"]');
	await vi.waitFor(() => expect(saved()).toBe('us'));
	await reload;

	await site.set(502);
	await press('input[value="other"]');
	await see("That wasn't saved.");
	await page.waitForSelector('input[value="us"]:checked');
	expect(saved()).toBe('us');
});

test('a new username shows in Settings and People without a reload, once it is accepted', async () => {
	const field = 'input[name="username"]';
	const typed = () => page.$eval(field, (input) => (input as HTMLInputElement).value);
	const type = async (name: string) => {
		await page.$eval(field, (input) => (input as HTMLInputElement).select());
		await page.type(field, name);
		await press('main form button[type="submit"]');
	};
	await open('/settings');
	await page.evaluate(() => ((window as unknown as { same: boolean }).same = true));
	await press('a[href="/settings/username"]');
	await page.waitForSelector(field);
	expect(await typed()).toBe('Ann');

	await type('BOB');
	await see('That username is taken.');
	expect(await typed()).toBe('BOB');

	await type('Beth');
	await vi.waitFor(() => expect(new URL(page.url()).pathname).toBe('/settings'));
	await see('Beth');
	await press('a[href="/settings/people"]');
	await see('Unused invite links');
	expect(await text()).toContain('Beth');
	expect(await text()).not.toContain('Ann');
	expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
});

test.each([
	{ setting: 'the weight unit', from: 'kg', to: 'st', next: 'lb' },
	{ setting: 'the main number', from: 'left', to: 'eaten', next: 'left' },
	{ setting: 'the country', from: 'uk', to: 'us', next: 'other' },
	{ setting: 'food amounts', from: 'g', to: 'oz', next: 'g' }
])(
	'$setting goes back to what was saved last, even if the page has not loaded again since',
	async ({ from, to, next }) => {
		const option = (value: string) => `input[value="${value}"]`;
		await open('/settings');
		await page.waitForSelector(`${option(from)}:checked`);
		const reload = site.hold('/settings/__data.json?x-sveltekit-invalidated=01');
		await press(option(to));
		await reload.answered;

		// Only the save fails, so the reload is still on its way when the page goes back.
		await page.evaluate(() => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				if (init?.method === 'POST') throw new TypeError('Failed to fetch');
				return real(input, init);
			};
		});
		await press(option(next));
		await see("That wasn't saved.");
		await page.waitForSelector(`${option(to)}:checked`, { timeout: 5000 });
		reload.release();
	}
);

/** Every layout there is. */
const LAYOUTS = [
	{ width: 390, height: 844, insets: { top: 47, bottom: 34 } },
	{ width: 466, height: 678, insets: { right: 84 }, layout: 'column' },
	{ width: 951, height: 669, insets: { right: 84 }, layout: 'split' },
	{ width: 669, height: 869, insets: { top: 47, bottom: 34 }, layout: 'upright' },
	{ width: 1280, height: 800, insets: {} }
];

/** Resizes the page to one of the layouts, and waits for the page to take it up. */
async function fold(session: CDPSession, { width, height, insets, layout }: (typeof LAYOUTS)[0]) {
	await page.setViewport({ width, height, isMobile: true, hasTouch: true });
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
	await page.waitForFunction(
		(layout) => document.documentElement.dataset.layout === layout,
		{},
		layout
	);
}

const CANCELLED = 'Link cancelled. It no longer works.';
const STOPPED = 'That link had already stopped working.';

test('the result of cancelling an invite shows at the foot of a long page', async () => {
	db.delete(users)
		.where(notInArray(users.id, [ann, bob]))
		.run();
	const { passwordHash } = db.select().from(users).get()!;
	for (let i = 0; i < 30; i++) {
		const username = `Person ${i}`;
		db.insert(users)
			.values({ username, usernameKey: username.toLowerCase(), role: 'member', passwordHash })
			.run();
	}
	for (let i = 0; i < 20; i++) createInvite(db);

	/** Where each status region that says something is, and whether it can be seen there. */
	const said = () =>
		page.$$eval('[role="status"]', (regions) =>
			regions
				.filter((region) => region.textContent!.trim())
				.map((region) => {
					const words = region.querySelector('span') ?? region;
					const { top, right, bottom, left } = words.getBoundingClientRect();
					return {
						text: words.textContent!.trim(),
						within: top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth,
						onTop: region.contains(
							document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
						)
					};
				})
		);
	const shows = (text: string, at: string) =>
		vi.waitFor(async () => {
			expect(await said(), at).toEqual([{ text, within: true, onTop: true }]);
			expect(await page.evaluate(() => document.activeElement?.textContent), at).toBe(
				'Unused invite links'
			);
		});
	/** Cancels the last link on the page, which is the oldest. */
	const cancel = () => press('li:last-child form[action="?/cancel"] button');
	const left = () => page.$$eval('form[action="?/cancel"]', (forms) => forms.length);

	const session = await page.createCDPSession();
	for (const layout of LAYOUTS) {
		const at = `at ${layout.width}`;
		await open('/settings/people');
		await fold(session, layout);
		expect(await page.evaluate(() => document.body.scrollHeight), at).toBeGreaterThan(
			3 * layout.height
		);
		await cancel();
		await shows(CANCELLED, at);
	}

	// The same words again are a new element, so they're announced again.
	const first = await page.waitForSelector('[role="status"] span ::-p-text(Link cancelled)');
	const before = await left();
	await cancel();
	await vi.waitFor(async () => expect(await left()).toBe(before - 1));
	await shows(CANCELLED, 'again');
	expect(await first!.evaluate((element) => element.isConnected)).toBe(false);

	const last = await page.$$eval('input[name="id"]', (inputs) =>
		Number((inputs.at(-1) as HTMLInputElement).value)
	);
	db.update(invites).set({ cancelledAt: new Date() }).where(eq(invites.id, last)).run();
	await cancel();
	await shows(STOPPED, 'already stopped');

	await press('button[aria-label="Dismiss"]');
	await vi.waitFor(async () => expect(await said()).toEqual([]));

	await cancel();
	await see(CANCELLED);
	await press('form[action="?/invite"] button');
	await see('Your new invite link');
	expect(await text()).not.toContain(CANCELLED);

	await cancel();
	await see(CANCELLED);
	await site.set(502);
	await cancel();
	await see("That wasn't saved.");
	expect(await page.$$eval('button[aria-label="Dismiss"]', (all) => all.length)).toBe(1);
	expect(await text()).not.toContain(CANCELLED);
});

test('Settings is one column on a phone and folded, and two on desktop', async () => {
	const session = await page.createCDPSession();
	await open('/settings');
	for (const layout of LAYOUTS) {
		const { width, insets } = layout;
		await fold(session, layout);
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
			const limit = layout.layout === 'split' ? width / 2 : width - (insets.right ?? 0);
			expect(right, at).toBeLessThanOrEqual(limit);
		} else {
			const [targets, choices, pages, account] = lefts;
			expect([pages, account]).toEqual([targets, choices]);
			expect(choices).toBeGreaterThan(targets);
			expect(tops[0]).toBe(tops[1]);
		}
	}
});

test('the version and commit are one line at the foot of Settings on every layout, and in the sidebar', async () => {
	const session = await page.createCDPSession();
	await open('/settings');
	for (const layout of LAYOUTS) {
		await fold(session, layout);
		const at = `at ${layout.width}`;
		const { wide, below, settings, sidebar } = await page.evaluate(() => {
			/** The icon, version and hash, as they're laid out. */
			const footOf = (within: string) => {
				const links = [...document.querySelectorAll(`${within} .version a`)];
				const boxes = links.map((link) => link.getBoundingClientRect());
				const middles = boxes.map((box) => Math.round(box.top + box.height / 2));
				return {
					shown: links.map((link) => link.textContent!.trim()),
					oneLine: Math.max(...middles) - Math.min(...middles) <= 1,
					top: Math.min(...boxes.map((box) => box.top)),
					right: Math.max(...boxes.map((box) => box.right)),
					bottom: Math.max(...boxes.map((box) => box.bottom))
				};
			};
			const nav = document.querySelector('.sidebar')!.getBoundingClientRect();
			const foot = footOf('.sidebar');
			const settings = footOf('main');
			return {
				wide: document.documentElement.scrollWidth,
				below: settings.top - document.querySelector('.groups')!.getBoundingClientRect().bottom,
				settings,
				sidebar: nav.width
					? { ...foot, inside: foot.right <= nav.right, fromFoot: nav.bottom - foot.bottom }
					: null
			};
		});
		const expected = { shown: ['', expect.stringMatching(/^v/), 'a7e03b1'], oneLine: true };
		expect(wide, at).toBeLessThanOrEqual(layout.width);
		expect(settings, at).toMatchObject(expected);
		expect(below, at).toBeGreaterThan(0);
		if (layout.width < 1280) continue;
		expect(sidebar).toMatchObject({ ...expected, inside: true });
		expect(sidebar!.fromFoot).toBeLessThan(40);
	}
});

test('the version does not show on the offline page or to someone signed out', async () => {
	const shown = () => page.$$eval('a[href*="github.com/olimorris"]', (links) => links.length);
	await open('/offline');
	expect(await shown()).toBe(0);

	await page.deleteCookie(...(await page.cookies()));
	await open('/sign-in');
	expect(await shown()).toBe(0);
});
