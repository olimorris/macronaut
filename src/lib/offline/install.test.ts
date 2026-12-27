import { expect, test, vi } from 'vitest';
import {
	ago,
	ann,
	buildCopy,
	chrome,
	eat,
	eatOften,
	kept,
	onServer,
	open,
	page,
	press,
	remove,
	reopen,
	see,
	site,
	startApp,
	title,
	today,
	use
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
startApp();

test('Chrome finds nothing in the way of installing, and the manifest needs no sign-in', async () => {
	// Chrome never installs from a private window, which the other tests use.
	const page = await chrome.newPage();
	await page.goto(`${site.origin}/sign-in`);
	const session = await page.createCDPSession();
	const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
	const { url, errors, data } = await session.send('Page.getAppManifest');
	await page.close();

	expect(installabilityErrors).toEqual([]);
	expect(errors).toEqual([]);
	expect(url).toBe(`${site.origin}/manifest.webmanifest`);
	const manifest = JSON.parse(data!);
	expect(manifest).toMatchObject({
		name: 'Macronaut',
		display: 'standalone',
		start_url: '/',
		icons: [
			{ sizes: '192x192', purpose: 'any' },
			{ sizes: '512x512', purpose: 'any' },
			{ sizes: '512x512', purpose: 'maskable' }
		]
	});
	for (const { src } of manifest.icons) {
		const icon = await fetch(site.origin + src);
		expect([icon.status, icon.headers.get('content-type')]).toEqual([200, 'image/png']);
	}
});

test('the service worker is checked for a new copy each time', async () => {
	const reply = await fetch(`${site.origin}/service-worker.js`);
	expect(reply.status).toBe(200);
	expect(reply.headers.get('cache-control')).toBe('no-cache');
});

test("the browser's colour matches the page, whatever the device or Appearance says", async () => {
	await use();
	const colours = () =>
		page.evaluate(() => {
			const canvas = document.createElement('canvas').getContext('2d')!;
			// Gives the colour back as hex.
			canvas.fillStyle = getComputedStyle(document.body).backgroundColor;
			const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')]
				.filter((meta) => matchMedia(meta.media).matches)
				.map((meta) => meta.content);
			return { page: canvas.fillStyle, bars };
		});
	const light = { page: '#f1f6f3', bars: ['#f1f6f3'] };
	const dark = { page: '#120e26', bars: ['#120e26'] };

	for (const [device, expected] of [
		['light', light],
		['dark', dark]
	] as const) {
		await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: device }]);
		await open('/settings');
		expect(await colours()).toEqual(expected);
		await press('input[value="light"]');
		expect(await colours()).toEqual(light);
		await press('input[value="dark"]');
		expect(await colours()).toEqual(dark);
		await open('/settings');
		expect(await colours()).toEqual(dark);
		await press('input[value="device"]');
		expect(await colours()).toEqual(expected);
	}
});

test('all text is in DM Sans, and nothing comes from another host', async () => {
	await use();
	const hosts = new Set<string>();
	page.on('request', (request) => {
		const { protocol, host } = new URL(request.url());
		if (protocol.startsWith('http')) hosts.add(host);
	});
	for (const path of ['/', '/add', '/settings']) {
		await open(path);
		const fonts = await page.evaluate(async () => {
			await document.fonts.ready;
			const used = [...document.body.querySelectorAll('*')].map(
				(element) => getComputedStyle(element).fontFamily.split(',')[0]
			);
			const loaded = [...document.fonts].filter(({ status }) => status === 'loaded');
			return { used: [...new Set(used)], loaded: loaded.length };
		});
		expect(fonts.used, path).toEqual(['"DM Sans Variable"']);
		expect(fonts.loaded, path).toBeGreaterThan(0);
	}
	expect([...hosts]).toEqual([new URL(site.origin).host]);
});

test("nothing sits under a phone's status bar or home indicator", async () => {
	await use();
	const session = await page.createCDPSession();
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 50, bottom: 34 } });
	for (const path of ['/', '/add', '/settings']) {
		await open(path);
		const { top, gap } = await page.evaluate(() => {
			const boxes = () =>
				[...document.querySelectorAll('h1, a, button, input, select')]
					.filter((element) => element.getClientRects().length > 0)
					.map((element) => element.getBoundingClientRect());
			scrollTo(0, 0);
			const top = Math.min(...boxes().map((box) => box.top));
			scrollTo(0, document.documentElement.scrollHeight);
			return { top, gap: innerHeight - Math.max(...boxes().map((box) => box.bottom)) };
		});
		expect(top, path).toBeGreaterThanOrEqual(50);
		expect(gap, path).toBeGreaterThanOrEqual(34);
	}
});

test('only files, the empty page, the saved days and what can be added are stored', async () => {
	eat(ann, today, 'Secret snack');
	await use();
	const paths = [
		'/sign-in',
		'/setup',
		'/invite?token=made-up',
		'/settings',
		'/settings/people',
		'/settings/connections',
		'/settings/two-factor',
		'/settings/two-factor/recovery-codes',
		'/oauth/authorize?client_id=x',
		'/mcp',
		'/.well-known/oauth-protected-resource'
	];
	const visits = 2;
	for (let visit = 0; visit < visits; visit++) {
		// Some of these answer with an error or a redirect.
		for (const path of paths) await page.goto(site.origin + path).catch(() => {});
	}
	await open();
	await page.evaluate(async (paths) => {
		for (const path of paths) await fetch(path);
	}, paths);
	for (const path of paths) {
		const sent = site.requests.filter((request) => request === `GET ${path}`);
		expect(sent.length, path).toBeGreaterThanOrEqual(visits + 1);
	}

	const stored = await page.evaluate(async () => {
		const files: { path: string; body: string }[] = [];
		for (const name of await caches.keys()) {
			const cache = await caches.open(name);
			for (const request of await cache.keys()) {
				const body = await (await cache.match(request))!.text();
				files.push({ path: new URL(request.url).pathname, body });
			}
		}
		return { files, databases: (await indexedDB.databases()).map(({ name }) => name) };
	});
	const notBuilt = stored.files
		.map(({ path }) => path)
		.filter((path) => !path.startsWith('/_app/immutable/'));
	expect(notBuilt.sort()).toEqual([
		'/apple-touch-icon.png',
		'/favicon.svg',
		'/icon-192.png',
		'/icon-512.png',
		'/manifest.webmanifest',
		'/offline'
	]);
	expect(stored.files.find(({ path }) => path === '/offline')!.body).not.toMatch(/Ann|Secret/);
	expect(stored.databases.sort()).toEqual(['macronaut-offline', 'macronaut-waiting']);
	expect(Object.keys(await kept()).sort()).toEqual(['days', 'lists', 'owner']);
});

// 5 is from before the weight had its time, and 1 from before alcohol and caffeine.
test.each([
	['does not know', 99, 99],
	['has replaced', 5, 1]
])('days and lists saved in a format this version %s are never used', async (_, days, lists) => {
	eatOften(ann, 'Flat white');
	await use();
	await page.evaluate(
		(days, lists) =>
			new Promise<void>((done) => {
				const opening = indexedDB.open('macronaut-offline');
				opening.onsuccess = () => {
					const store = opening.result.transaction('offline', 'readwrite').objectStore('offline');
					store.put({ format: days, days: 'something else' }, 'days');
					const saved = store.get('lists');
					saved.onsuccess = () => store.put({ ...saved.result, format: lists }, 'lists');
					store.transaction.oncomplete = () => {
						opening.result.close();
						done();
					};
				};
			}),
		days,
		lists
	);
	await site.set('stopped');
	await reopen();
	await see('No days are saved on this device.');
	expect((await kept()).days).toBeUndefined();
	await open('/add?meal=breakfast');
	await page.waitForSelector('select[aria-label="Meal"]');
	expect(await page.$('button[aria-label="Add Flat white"]')).toBeNull();

	await site.set('up');
	await reopen();
	await vi.waitFor(
		async () => expect(await kept()).toMatchObject({ days: { format: 6 }, lists: { format: 2 } }),
		20_000
	);
});

// Last, because it leaves the new version running.
test('a new version is used straight away, and takes over once the old one is closed', async () => {
	const second = buildCopy([
		['src/lib/ui/Day.svelte', 'Nothing logged yet', 'Nothing eaten yet'],
		['src/lib/offline/format.ts', 'export const FORMAT = 6', 'export const FORMAT = 7']
	]);
	const cacheNames = () => page.evaluate(() => caches.keys());
	eatOften(ann, 'Flat white');
	try {
		await use();
		const [oldCache] = await cacheNames();
		await site.run(second);

		// Left open from the old version, it still works.
		await press('a[aria-label="Previous day"]');
		await see(title(ago(1)));
		await press('nav[aria-label="Main"] a[href^="/add"]');
		await see('Type in calories');
		await site.set('stopped');
		await page.select('select[aria-label="Meal"]', 'breakfast');
		await press('button[aria-label="Add Flat white"]');
		await see('Added Flat white');
		await press('header a[aria-label="Close"]');
		await see('1 waiting to send');
		await site.set('up');

		await open();
		await see('Nothing eaten yet');
		// What waited in the old version is still there for the new one.
		await vi.waitFor(
			() => expect(onServer(ann, ago(1))).toMatchObject([{ name: 'Flat white' }]),
			20_000
		);
		await vi.waitFor(async () => expect(await cacheNames()).toHaveLength(2), 20_000);
		expect(await cacheNames()).toContain(oldCache);
		// The old service worker leaves the new server's days alone.
		expect((await kept()).days?.format).toBe(6);

		await vi.waitFor(
			async () => {
				// With nothing open, the new version can take over.
				await page.goto('about:blank');
				await open();
				expect(await cacheNames()).toHaveLength(1);
			},
			{ timeout: 20_000, interval: 500 }
		);
		expect(await cacheNames()).not.toContain(oldCache);
		await vi.waitFor(async () => expect((await kept()).days?.format).toBe(7), 20_000);

		await site.set('stopped');
		await reopen();
		await see('Nothing eaten yet');
		await see("You're offline. Days last updated");
	} finally {
		remove(second);
	}
});
