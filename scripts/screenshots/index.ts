// Retakes the README's screenshots: `bun run screenshots`. It builds a copy of the app, fills a
// temporary database with a made-up week, and takes each screen in Chrome, in light and dark.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { pretendCamera, show } from '../../src/routes/scan/testing.ts';
import { BARCODE, PASSWORD, seed, USERNAME } from './data.ts';
import { closeUp, draw, worktop } from './packet.ts';

const ROOT = join(import.meta.dirname, '../..');
const OUT = join(ROOT, 'docs/screenshots');

const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1200, height: 800 };
const FOLDING = { width: 951, height: 669, isMobile: true, hasTouch: true };

interface Shot {
	name: string;
	path: string;
	viewport: typeof PHONE | typeof DESKTOP;
	/** Screen pixels for each of the app's. Enough for twice the width the README shows it at. */
	scale: number;
	/** The corners' radius, in the app's pixels. */
	radius: number;
	/** Written under the screen, in the image, so that it stays with it when the row wraps. */
	caption?: string;
	safeArea?: { right: number; bottom: number };
	/** What the camera sees, as a page to take a picture of. */
	picture?: string;
	/** A phone to put over the bottom left corner. */
	phone?: Shot;
	/** Gets the screen ready, once it has opened. */
	ready?: (page: Page) => Promise<unknown>;
}

const SHOTS: Shot[] = [
	{ name: 'today-desktop', path: '/', viewport: DESKTOP, scale: 1.5, radius: 14 },
	{ name: 'today-phone', path: '/', viewport: PHONE, scale: 1.5, radius: 44 },
	{
		name: 'add-food',
		path: '/add?meal=breakfast',
		viewport: PHONE,
		scale: 1.5,
		radius: 44,
		caption: 'Add food'
	},
	{
		name: 'scan',
		path: '/scan?meal=snacks',
		viewport: PHONE,
		scale: 1.5,
		radius: 44,
		caption: 'Scan with a food found',
		async ready(page) {
			await show(page, BARCODE);
			await page.waitForSelector('.sheet .stepper');
		}
	},
	{
		name: 'weight',
		path: '/weight',
		viewport: PHONE,
		scale: 1.5,
		radius: 44,
		caption: 'Weight',
		async ready(page) {
			await page.locator('::-p-text(3 months)').click();
		}
	},
	{
		name: 'folding',
		path: '/',
		viewport: FOLDING,
		scale: 1.5,
		radius: 36,
		safeArea: { right: 84, bottom: 34 },
		ready: (page) => page.waitForSelector('html[data-layout="split"]')
	}
];

async function findFood(page: Page) {
	await show(page, BARCODE);
	await page.waitForSelector('.sheet .stepper');
}

const OPTION_A: Shot = {
	name: 'a-close-up',
	path: '/scan?meal=snacks',
	viewport: PHONE,
	scale: 1.5,
	radius: 44,
	picture: closeUp,
	ready: findFood
};
const OPTIONS: Shot[] = [
	OPTION_A,
	{ ...OPTION_A, name: 'b-worktop', picture: worktop },
	{
		name: 'c-today-and-scan',
		path: '/',
		viewport: DESKTOP,
		scale: 1.5,
		radius: 14,
		phone: OPTION_A
	}
];

const CHROME = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome'
].find((path) => path && existsSync(path));

/**
 * Only what a program needs to run. Settings such as `DATABASE_PATH`, which `bun run` reads from
 * `.env`, don't reach the build or the app.
 */
const environment = (more: Record<string, string> = {}) => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	TMPDIR: process.env.TMPDIR,
	NODE_ENV: 'production',
	...more
});

/** Builds a copy of the repo, so the repo's own build is left alone. */
function build(folder: string) {
	const names = ['src', 'static', 'data', 'drizzle', 'package.json', 'tsconfig.json'];
	for (const name of [...names, 'vite.config.ts']) {
		cpSync(join(ROOT, name), join(folder, name), { recursive: true });
	}
	symlinkSync(join(ROOT, 'node_modules'), join(folder, 'node_modules'));

	const vite = join(ROOT, 'node_modules/vite/bin/vite.js');
	const built = spawnSync(process.execPath, [vite, 'build'], { cwd: folder, env: environment() });
	if (built.status !== 0) throw new Error(`The build failed: ${built.stderr}`);
}

async function freePort() {
	const server = createServer().listen(0);
	await once(server, 'listening');
	const { port } = server.address() as AddressInfo;
	server.close();
	return port;
}

/** Runs the built app. It can't reach Open Food Facts, and `asked` says whether it tried. */
async function start(folder: string, database: string) {
	const block = join(folder, 'no-open-food-facts.mjs');
	writeFileSync(
		block,
		`const real = globalThis.fetch;
		globalThis.fetch = async (address, init) => {
			if (!String(address?.url ?? address).includes('openfoodfacts.')) return real(address, init);
			console.log('ASKED OPEN FOOD FACTS');
			throw new Error('No requests to Open Food Facts while taking screenshots');
		};`
	);

	const port = await freePort();
	const origin = `http://localhost:${port}`;
	const app = spawn(process.execPath, ['--import', block, 'build'], {
		cwd: folder,
		env: environment({
			PORT: String(port),
			ORIGIN: origin,
			DATABASE_PATH: database,
			BACKUPS_PATH: join(folder, 'backups')
		})
	});

	let output = '';
	app.stdout.on('data', (data) => (output += data));
	app.stderr.on('data', (data) => (output += data));
	const until = Date.now() + 20_000;
	while (!output.includes('Listening on')) {
		if (app.exitCode !== null || Date.now() > until) {
			app.kill();
			throw new Error(`The app didn't start: ${output}`);
		}
		await new Promise((done) => setTimeout(done, 100));
	}
	return { app, origin, asked: () => output.includes('ASKED OPEN FOOD FACTS') };
}

async function signIn(page: Page, origin: string) {
	await page.goto(`${origin}/sign-in`);
	await page.type('input[name="login"]', USERNAME);
	await page.type('input[name="password"]', PASSWORD);
	await Promise.all([page.waitForNavigation(), page.click('form button[type="submit"]')]);
}

/** Takes one screen, as a PNG in base64. */
async function take(chrome: Browser, origin: string, shot: Shot, theme: string) {
	const context = await chrome.createBrowserContext();
	const page = await context.newPage();
	await page.setViewport(PHONE);
	await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
	await signIn(page, origin);

	const session = await page.createCDPSession();
	if (shot.safeArea) {
		await session.send('Emulation.setSafeAreaInsetsOverride', { insets: shot.safeArea });
	}
	await page.setViewport({ ...shot.viewport, deviceScaleFactor: shot.scale });
	await pretendCamera(page, { picture: shot.picture && (await draw(chrome, shot.picture)) });
	await page.goto(origin + shot.path);
	// SvelteKit adds this once the page has started.
	await page.waitForSelector('#svelte-announcer');
	await shot.ready?.(page);
	await page.evaluate(() => document.fonts.ready);
	// For anything that moves into place.
	await new Promise((done) => setTimeout(done, 1500));

	const image = await page.screenshot({ encoding: 'base64' });
	await context.close();
	return image;
}

/** Rounds a screen's corners and gives it an edge, so that it stands out on either theme. */
async function frame(chrome: Browser, image: string, shot: Shot, theme: string) {
	const page = await chrome.newPage();
	const { width, height } = shot.viewport;
	// A captioned screen has space at its sides too, to keep it apart from the next one.
	const [sides, below] = shot.caption ? [12, 56] : [0, 0];
	const size = { width: width + 2 + sides * 2, height: height + 2 + below };
	await page.setViewport({ ...size, deviceScaleFactor: shot.scale });
	const [edge, text] = theme === 'dark' ? ['#3d444d', '#9198a1'] : ['#d1d9e0', '#59636e'];
	await page.setContent(
		`<body style="margin: 0 ${sides}px; text-align: center; color: ${text};
				font: 24px/${below}px system-ui, sans-serif">
			<img src="data:image/png;base64,${image}" style="display: block; width: ${width}px;
				height: ${height}px; border: 1px solid ${edge}; border-radius: ${shot.radius}px">
			${shot.caption ?? ''}
		</body>`
	);
	const framed = await page.screenshot({ type: 'webp', quality: 82, omitBackground: true });
	await page.close();
	return framed;
}

/** Puts a phone over a framed desktop screen's bottom left corner. Both are framed already. */
async function overlap(chrome: Browser, desktop: Uint8Array, phone: Uint8Array, shot: Shot) {
	const page = await chrome.newPage();
	// Where only the empty foot of the sidebar is behind the phone.
	const [left, below, width, top] = [80, 126, 264, 334];
	const size = { width: shot.viewport.width + 2 + left, height: shot.viewport.height + 2 + below };
	await page.setViewport({ ...size, deviceScaleFactor: shot.scale });
	const address = (image: Uint8Array) =>
		`data:image/webp;base64,${Buffer.from(image).toString('base64')}`;
	await page.setContent(
		`<body style="margin: 0">
			<img src="${address(desktop)}" style="position: absolute; left: ${left}px; top: 0;
				width: ${shot.viewport.width + 2}px">
			<img src="${address(phone)}" style="position: absolute; left: 20px; top: ${top}px;
				width: ${width}px; border-radius: 30px; box-shadow: 0 4px 16px #0004">
		</body>`
	);
	const both = await page.screenshot({ type: 'webp', quality: 82, omitBackground: true });
	await page.close();
	return both;
}

if (!CHROME) throw new Error('This needs Google Chrome. Set CHROME_PATH to where it is.');

const folder = mkdtempSync(join(tmpdir(), 'macronaut-screenshots-'));
const remove = () => rmSync(folder, { recursive: true, force: true });
process.on('SIGINT', () => {
	remove();
	process.exit(130);
});

let server: Awaited<ReturnType<typeof start>> | undefined;
let chrome: Browser | undefined;
try {
	console.log('Building the app');
	if (process.env.BUILT) cpSync(process.env.BUILT, folder, { recursive: true });
	else build(folder);
	const database = join(folder, 'screenshots.db');
	await seed(database, join(ROOT, 'drizzle'));
	server = await start(folder, database);
	chrome = await puppeteer.launch({ executablePath: CHROME, headless: true });

	// OPTIONS STAGE: goes once the user has chosen.
	if (process.argv.includes('--options')) {
		const { origin } = server;
		const options = join(import.meta.dirname, 'options');
		mkdirSync(options, { recursive: true });
		await Promise.all(
			['light', 'dark'].map(async (theme) => {
				const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
				const done = new Map<Shot, Uint8Array>();
				for (const shot of OPTIONS) {
					let image = await frame(browser, await take(browser, origin, shot, theme), shot, theme);
					if (shot.phone) image = await overlap(browser, image, done.get(shot.phone)!, shot);
					done.set(shot, image);
					writeFileSync(join(options, `${shot.name}-${theme}.webp`), image);
				}
				await browser.close();
			})
		);
		if (server.asked()) throw new Error('The app tried to ask Open Food Facts');
	} else {
		// Kept until they've all worked, so that a failure leaves the old set as it was.
		const images = new Map<string, Uint8Array>();
		for (const shot of SHOTS) {
			for (const theme of ['light', 'dark']) {
				const file = `${shot.name}-${theme}.webp`;
				console.log(`Taking ${file}`);
				const image = await take(chrome, server.origin, shot, theme);
				images.set(file, await frame(chrome, image, shot, theme));
			}
		}
		if (server.asked()) throw new Error('The app tried to ask Open Food Facts');

		mkdirSync(OUT, { recursive: true });
		for (const [file, image] of images) writeFileSync(join(OUT, file), image);
		const bytes = [...images.keys()].reduce((sum, f) => sum + readFileSync(join(OUT, f)).length, 0);
		console.log(`Saved ${images.size} images, ${Math.round(bytes / 1000)} kB in all`);
	}
} finally {
	await chrome?.close();
	server?.app.kill();
	remove();
}
