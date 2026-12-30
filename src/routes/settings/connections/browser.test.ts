import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { PASSWORD } from '#lib/server/auth/testing.ts';
import { addedApps, connections, keys, weightCodes } from '#lib/server/db/schema.ts';
import { createKey } from '#lib/server/keys/keys.ts';
import { createWeightCode } from '#lib/server/keys/weight-codes.ts';
import { addApp } from '#lib/server/oauth/added-apps.ts';
import { startConnection } from '#lib/server/oauth/connections.ts';
import {
	ann,
	db,
	open,
	page,
	press,
	remove,
	see,
	signIn,
	site,
	startApp
} from '#lib/offline/testing.ts';

/** What only a browser can show: asking before ending, a secret that goes, and the pages' layouts. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const CLAUDE = 'https://claude.ai/oauth/mcp-oauth-client-metadata';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';

/** Stands in for claude.ai, which the app asks about itself. */
const scripts = mkdtempSync(join(tmpdir(), 'macronaut-stand-in-'));
writeFileSync(
	join(scripts, 'stand-in.mjs'),
	`globalThis.fetch = async () => Response.json({
		client_id: '${CLAUDE}',
		client_name: 'Claude',
		redirect_uris: ['${CALLBACK}'],
		grant_types: ['authorization_code', 'refresh_token'],
		response_types: ['code'],
		token_endpoint_auth_method: 'none'
	});`
);
process.env.NODE_OPTIONS = `--import ${join(scripts, 'stand-in.mjs')}`;
afterAll(() => remove(scripts));
startApp();

const LIST = '/settings/connections';
const APPROVAL = `/oauth/authorize?${new URLSearchParams({
	client_id: CLAUDE,
	redirect_uri: CALLBACK,
	response_type: 'code',
	code_challenge: 'c'.repeat(43),
	code_challenge_method: 'S256',
	scope: 'log:read log:add log:manage',
	resource: 'RESOURCE'
})}`;
const approval = () => APPROVAL.replace('RESOURCE', encodeURIComponent(`${site.origin}/mcp`));

beforeEach(async () => {
	for (const table of [connections, addedApps, keys, weightCodes]) db.delete(table).run();
	await signIn('Ann');
});

const addAll = () => {
	startConnection(db, { userId: ann, appId: 'app', appName: 'Claude', scope: 'log:read' });
	createKey(db, { userId: ann, name: 'Laptop', scope: 'log:read log:add' });
	createWeightCode(db, ann, 'Bathroom scale');
};
const left = () =>
	[connections, keys, weightCodes].map((table) => db.select().from(table).all().length);
const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim());

test('End asks first, says what is lost, and only ends it once confirmed', async () => {
	addAll();
	await open(LIST);
	const asks = async (name: string, loses: string) => {
		await press(`button[aria-label^="End ${name},"]`);
		await page.waitForSelector('dialog[open]');
		const asked = await page.$eval('dialog', (dialog) => dialog.innerText);
		expect(asked).toContain(`End ${name}?`);
		expect(asked).toContain(loses);
	};
	/** The dialog says it has closed a moment after it does. */
	const closed = async () => {
		await page.waitForSelector('dialog:not([open])');
		await page.evaluate(() => new Promise(requestAnimationFrame));
	};

	await asks('Claude', 'read your log, goals, saved meals or weight');
	await press('dialog form button[type="button"]');
	await closed();
	expect(left()).toEqual([1, 1, 1]);

	await asks('Bathroom scale', 'add weights');
	await press('dialog button[type="submit"]');
	await see('Bathroom scale has ended.');
	expect(left()).toEqual([1, 1, 0]);
	await vi.waitFor(async () => expect(await focused()).toBe('Scale'));

	await asks('Laptop', 'read or change your log');
	await press('dialog button[type="submit"]');
	await see('Laptop has ended.');
	await asks('Claude', 'read your log');
	await press('dialog button[type="submit"]');
	await see('Nothing is connected');
	expect(left()).toEqual([0, 0, 0]);
	await vi.waitFor(async () => expect(await focused()).toBe('Nothing is connected'));
});

test('Remove asks first, and takes the added app and its connection', async () => {
	const { id } = addApp(db, { userId: ann, name: 'Gemini', redirectUri: null });
	startConnection(db, { userId: ann, appId: id, appName: 'Gemini', scope: 'log:read' });
	const apps = () => db.select().from(addedApps).all().length;
	await open(LIST);

	await press('button[aria-label^="Remove Gemini,"]');
	await page.waitForSelector('dialog[open]');
	const asked = await page.$eval('dialog', (dialog) => dialog.innerText);
	expect(asked).toContain('Remove Gemini?');
	expect(asked).toContain('It and its connections are deleted');
	expect([apps(), ...left()]).toEqual([1, 1, 0, 0]);

	await press('dialog button[type="submit"]');
	await see('Nothing is connected');
	expect([apps(), ...left()]).toEqual([0, 0, 0, 0]);
});

test('a page the browser brings back hides the secret of an app just added', async () => {
	await open(`${LIST}/new-app`);
	await page.type('input[name="name"]', 'Gemini');
	await press('.foot button');
	await see('Your new app');
	const secret = await page.$eval('pre', (pre) => pre.innerText);
	const saved = await page.evaluate(() =>
		JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }])
	);
	expect(saved).not.toContain(secret);

	await page.evaluate(() =>
		dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
	);
	await page.waitForSelector('input[name="name"]');
	expect(await page.content()).not.toContain(secret);
});

test('a mistake keeps all but the password, and a key made is gone after coming back', async () => {
	const values = () =>
		page.$$eval('input[name="name"], input[name="password"], input:checked', (all) =>
			all.map((input) => (input as HTMLInputElement).value)
		);
	await open(`${LIST}/new-key`);
	await page.type('input[name="name"]', 'Laptop');
	await press('input[value="log:read log:add"]');
	await page.type('input[name="password"]', 'wrong');
	await press('.foot button');
	await page.waitForSelector('input[name="password"][aria-invalid]');
	await vi.waitFor(async () => expect(await values()).toEqual(['Laptop', 'log:read log:add', '']));
	const [error, foot] = await page.evaluate(() => [
		document.querySelector('.error:has(svg)')!.getBoundingClientRect().bottom,
		document.querySelector('.screen > .foot')!.getBoundingClientRect().top
	]);
	expect(error).toBeLessThanOrEqual(foot);

	await page.type('input[name="password"]', PASSWORD);
	await press('.foot button');
	await see('Your new API key');
	const token = await page.$eval('pre', (pre) => pre.innerText);
	const shown = () =>
		page.$$eval('pre', (all) => all.filter((pre) => pre.checkVisibility()).length);
	expect(await focused()).toContain('only shown once');

	// The setup follows the choice.
	await see('claude mcp add');
	await press('input[value="other"]');
	await see(`Authorization: Bearer ${token}`);
	expect(await shown()).toBe(3);

	const saved = await page.evaluate(() =>
		JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }])
	);
	expect(saved).not.toContain(token);

	await page.goto(`${site.origin}/health`);
	await page.goBack();
	await see('Make an API key');
	expect(await page.content()).not.toContain(token);
	expect(db.select().from(keys).all()).toHaveLength(1);
});

test.each([
	['API key', 'new-key', keys],
	['weight code', 'new-scale', weightCodes]
])(
	'a page the browser brings back hides the old %s, and shows the next',
	async (name, at, table) => {
		const make = async () => {
			await page.type('input[name="name"]', 'Mine');
			await page.type('input[name="password"]', PASSWORD);
			await press('.foot button');
			await see(`Your new ${name}`);
			return page.$eval('pre', (pre) => pre.innerText);
		};
		await open(`${LIST}/${at}`);
		const first = await make();
		const saved = await page.evaluate(() =>
			JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }])
		);
		expect(saved).not.toContain(first);

		// What leaving does. Whether the page is then kept is up to the browser.
		await page.evaluate(() =>
			dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
		);
		await page.waitForSelector('input[name="name"]');
		expect(await page.content()).not.toContain(first);

		const second = await make();
		expect(second).toMatch(/^macronaut_/);
		expect(second).not.toBe(first);
		expect(db.select().from(table).all()).toHaveLength(2);
	}
);

test('a wrong password on the approval page is shown in view, and keeps the choice', async () => {
	await page.setViewport({ width: 390, height: 500, isMobile: true, hasTouch: true });
	await open(approval());
	await press('input[value="log:read log:add"]');
	await page.type('input[name="password"]', 'wrong');
	await press('.foot button[form="allow"]');
	await page.waitForSelector('input[name="password"][aria-invalid]');
	await see("That isn't your password.");

	await vi.waitFor(async () => {
		const { top, bottom, foot } = await page.evaluate(() => {
			const error = document.querySelector('.error:has(svg)')!.getBoundingClientRect();
			const foot = document.querySelector('.screen > .foot')!.getBoundingClientRect().top;
			return { top: error.top, bottom: error.bottom, foot };
		});
		expect(top).toBeGreaterThanOrEqual(0);
		expect(bottom).toBeLessThanOrEqual(foot);
	});
	const values = await page.$$eval('input[name="password"], input:checked', (all) =>
		all.map((input) => (input as HTMLInputElement).value)
	);
	expect(values).toEqual(['log:read log:add', '']);
	expect(db.select().from(connections).all()).toEqual([]);
});

test('Refuse and Allow stay in view, and no page crosses the fold or is cut off', async () => {
	addAll();
	const { id } = addApp(db, {
		userId: ann,
		name: 'Gemini',
		redirectUri: `https://oauth-redirect.example.com/r/custom-mcp-${'1'.repeat(60)}`
	});
	addApp(db, { userId: ann, name: 'x'.repeat(50), redirectUri: null });
	const session = await page.createCDPSession();
	const layouts = [
		{ width: 390, height: 844, insets: { top: 47, bottom: 34 } },
		{ width: 466, height: 678, insets: { right: 84 } },
		{ width: 951, height: 669, insets: { right: 84 } },
		{ width: 669, height: 869, insets: { top: 47, bottom: 34 } },
		{ width: 1280, height: 800, insets: {} }
	];
	const pages = ['new-app', `apps/${id}`, 'new-key', 'new-scale'].map((at) => `${LIST}/${at}`);
	for (const path of [LIST, ...pages, approval()]) {
		await open(path);
		for (const { width, height, insets } of layouts) {
			await page.setViewport({ width, height, isMobile: true, hasTouch: true });
			await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
			const at = `${path} at ${width}`;
			const layout = { 466: 'column', 951: 'split', 669: 'upright' }[width];
			await page.waitForFunction(
				(layout) => document.documentElement.dataset.layout === layout,
				{},
				layout
			);
			const found = await page.evaluate(() => {
				const edges = [...document.querySelectorAll('main .screen *')].map(
					(element) => element.getBoundingClientRect().right
				);
				return {
					right: Math.max(...edges),
					wide: document.documentElement.scrollWidth,
					foot: document.querySelector('.screen > .foot')?.getBoundingClientRect().bottom,
					bar: document.querySelector('.bottom-bar') !== null
				};
			});
			expect(found.wide, at).toBeLessThanOrEqual(width);
			const limit = layout === 'split' ? width / 2 : width - (insets.right ?? 0);
			expect(found.right, at).toBeLessThanOrEqual(limit);
			if (path !== LIST && width < 1280) expect(Math.round(found.foot!), at).toBe(height);
			expect(found.bar, at).toBe(false);
		}
	}
});
