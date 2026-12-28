/** Runs built copies of the app behind a proxy the tests control, and opens them in Chrome. */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import {
	cpSync,
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { createServer, request, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer, { type Browser, type BrowserContext, type Page } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { addAccount, PASSWORD } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { createdFoods, goals, sessions } from '#lib/server/db/schema.ts';
import { setMarkedComplete } from '#lib/server/log/complete.ts';
import { addLogEntry, entriesBetween, removeEntry } from '#lib/server/log/entries.ts';
import { dayLabel } from '#lib/ui/format.ts';
import type { Meal } from '#lib/ui/meals.ts';
import { dayAfter, localDay } from './moment.ts';
import type { Waiting } from './waiting.ts';

/**
 * Only a real browser has a service worker, and only a build has the list of files it keeps.
 * These tests are in a few files because Vitest runs files at the same time.
 */

const CHROME = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome'
].find((path) => path && existsSync(path));

/** Builds a copy of the repo, so the repo's own build is left alone. Returns its folder. */
export function buildCopy(changes: [file: string, from: string, to: string][] = []): string {
	const folder = mkdtempSync(join(tmpdir(), 'macronaut-offline-'));
	const names = ['src', 'static', 'data', 'drizzle', 'package.json', 'tsconfig.json'];
	for (const name of [...names, 'vite.config.ts']) {
		cpSync(name, join(folder, name), { recursive: true });
	}
	symlinkSync(resolve('node_modules'), join(folder, 'node_modules'));

	for (const [file, from, to] of changes) {
		const before = readFileSync(join(folder, file), 'utf8');
		if (!before.includes(from)) throw new Error(`${file} has no "${from}"`);
		writeFileSync(join(folder, file), before.replaceAll(from, to));
	}

	const vite = resolve('node_modules/vite/bin/vite.js');
	const built = spawnSync(process.execPath, [vite, 'build'], { cwd: folder, env: environment() });
	if (built.status !== 0) throw new Error(`The build failed: ${built.stderr}`);
	return folder;
}

const environment = () => ({ ...process.env, NODE_ENV: 'production', VITEST: undefined });

const portOf = (server: Server) => (server.address() as AddressInfo).port;

type Mode = 'up' | 'stopped' | 'silent' | number;

/** Stands between Chrome and the app, at one address whichever version is running. */
export class Site {
	/** Every request that reached here, such as `GET /settings`. */
	requests: string[] = [];
	private mode: Mode = 'up';
	private app?: ChildProcess;
	private appPort = 0;
	private port = 0;
	private sockets = new Set<Socket>();
	private waiting: { path: string; arrived: () => void; release: Promise<void> }[] = [];
	private server = createServer((incoming, reply) => {
		this.requests.push(`${incoming.method} ${incoming.url}`);
		if (this.mode === 'silent') return;
		if (typeof this.mode === 'number') {
			reply.writeHead(this.mode, { 'content-type': 'text/html' }).end('<h1>Bad gateway</h1>');
			return;
		}
		const { method, url, headers } = incoming;
		const onwards = request({ port: this.appPort, method, path: url, headers }, async (answer) => {
			const index = this.waiting.findIndex(({ path }) => path === url);
			if (index >= 0) {
				const [held] = this.waiting.splice(index, 1);
				held.arrived();
				await held.release;
			}
			reply.writeHead(answer.statusCode!, answer.headers);
			answer.pipe(reply);
		});
		onwards.on('error', () => (reply as ServerResponse).destroy());
		incoming.pipe(onwards);
	});

	constructor(private database: string) {
		this.server.on('connection', (socket) => {
			this.sockets.add(socket);
			socket.on('close', () => this.sockets.delete(socket));
		});
	}

	get origin() {
		return `http://localhost:${this.port}`;
	}

	async listen() {
		await new Promise<void>((done) => this.server.listen(this.port, done));
		this.port = portOf(this.server);
	}

	/** What Chrome gets: the app, nothing at all, no answer, or an error from a proxy. */
	async set(mode: Mode) {
		if (this.mode === 'stopped' && mode !== 'stopped') await this.listen();
		if (mode === 'stopped' && this.mode !== 'stopped') this.server.close();
		this.mode = mode;
		for (const socket of this.sockets) socket.destroy();
	}

	/** Holds back the app's next answer to a request, once it has made it. */
	hold(path: string) {
		let arrived = () => {};
		let release = () => {};
		const answered = new Promise<void>((done) => (arrived = done));
		this.waiting.push({ path, arrived, release: new Promise((done) => (release = done)) });
		return { answered, release };
	}

	/** Runs a built copy, in place of the one that's running. */
	async run(folder: string) {
		await this.stopApp();
		const free = createServer();
		await new Promise<void>((done) => free.listen(0, done));
		this.appPort = portOf(free);
		await new Promise((done) => free.close(done));

		let output = '';
		this.app = spawn(process.execPath, ['build'], {
			cwd: folder,
			env: {
				...environment(),
				PORT: String(this.appPort),
				ORIGIN: this.origin,
				DATABASE_PATH: this.database,
				BACKUPS_PATH: join(this.database, '..')
			}
		});
		this.app.stdout!.on('data', (data) => (output += data));
		this.app.stderr!.on('data', (data) => (output += data));
		await vi.waitFor(
			() => {
				if (!output.includes('Listening on')) throw new Error(`Not started: ${output}`);
			},
			{ timeout: 20_000 }
		);
	}

	private async stopApp() {
		if (!this.app) return;
		const stopped = new Promise((done) => this.app!.on('exit', done));
		this.app.kill('SIGKILL');
		await stopped;
	}

	async close() {
		await this.stopApp();
		for (const socket of this.sockets) socket.destroy();
		this.server.close();
	}
}

/** A Chrome of our own, with a new profile that's deleted when it closes. */
export function openChrome(): Promise<Browser> {
	if (!CHROME) throw new Error('These tests need Google Chrome. Set CHROME_PATH to where it is.');
	return puppeteer.launch({ executablePath: CHROME, headless: true });
}

export const remove = (folder: string) => rmSync(folder, { recursive: true, force: true });

const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true };

let data: string;
let context: BrowserContext;

export let db: Db;
export let site: Site;
export let chrome: Browser;
/** The one page that's open. `reopen` replaces it. */
export let page: Page;
export let ann: number;
export let bob: number;

export const today = localDay(new Date());
export const ago = (days: number) => dayAfter(today, -days)!;
/** What Today calls a day. `now` is for a test that changes the page's clock. */
export const title = (day: string, now = today) => dayLabel(day, now);

/**
 * Gives each test a new browser profile, and an install with Ann and Bob where nothing is logged.
 * `changes` are made to the app before it's built, as in `buildCopy`.
 */
export function startApp(changes?: Parameters<typeof buildCopy>[0]) {
	let folder: string;

	beforeAll(async () => {
		data = mkdtempSync(join(tmpdir(), 'macronaut-data-'));
		folder = buildCopy(changes);
		const database = join(data, 'test.db');
		db = openDatabase(database);
		ann = (await addAccount(db, 'Ann')).id;
		bob = (await addAccount(db, 'Bob')).id;
		site = new Site(database);
		await site.listen();
		await site.run(folder);
		chrome = await openChrome();
	});

	afterAll(async () => {
		await chrome?.close();
		await site?.close();
		db?.$client.close();
		for (const made of [data, folder]) if (made) remove(made);
	});

	beforeEach(async () => {
		emptyLogs();
		db.delete(goals).run();
		db.delete(sessions).run();
		site.requests = [];
		context = await chrome.createBrowserContext();
		page = await newPage();
	});

	afterEach(async () => {
		await site.set('up');
		await context.close();
	});
}

async function newPage() {
	const page = await context.newPage();
	await page.setViewport(PHONE);
	return page;
}

export function emptyLogs() {
	for (const person of [ann, bob]) {
		for (const { id } of entriesBetween(db, person, ago(30), today)) removeEntry(db, person, id);
		for (let days = 0; days < 7; days++) setMarkedComplete(db, person, ago(days), false);
	}
}

export function eat(userId: number, day: string, name: string, calories = 100) {
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId,
		day,
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name,
		calories,
		protein: 10,
		carbs: 20,
		fat: 5
	});
}

/** Creates a food with 50 kcal in 100 ml, and logs 200 ml of it, so that it's often logged. */
export function eatOften(userId: number, name: string, meal: Meal = 'breakfast') {
	const food = { name, per: 'ml', calories: 50, protein: 3, carbs: 4, fat: null } as const;
	const createdFoodId = db.insert(createdFoods).values(food).returning().get().id;
	addLogEntry(db, {
		id: crypto.randomUUID(),
		userId,
		day: ago(2),
		meal,
		addedBy: 'person',
		isEstimate: false,
		name,
		createdFoodId,
		amount: 200,
		amountUnit: 'ml',
		calories: 100
	});
	return createdFoodId;
}

/** Everything the server has for someone on a day. */
export const onServer = (userId: number, day = today) => entriesBetween(db, userId, day, day);

/** Opens a page and waits for its script, so that forms and buttons work. */
export async function open(path = '/') {
	await page.goto(site.origin + path);
	// SvelteKit adds this once the page has started.
	await page.waitForSelector('#svelte-announcer');
}
export const text = () => page.evaluate(() => document.body.innerText);
/** Waits for something to show. */
export const see = (words: string) =>
	vi.waitFor(async () => expect(await text()).toContain(words), { timeout: 20_000, interval: 50 });
/** Waits for Today to show its meals, with nothing in any of them. */
export const seeNothingLogged = () =>
	vi.waitFor(
		async () => {
			const count = (selector: string) => page.$$eval(selector, (all) => all.length);
			expect([await count('[data-meal]'), await count('a.food')]).toEqual([4, 0]);
		},
		{ timeout: 20_000, interval: 50 }
	);
/** Clicks what matches, however often the page draws it again meanwhile. */
export const press = async (selector: string) => {
	for (;;) {
		const element = await page.waitForSelector(selector);
		// Clicking one that has left the page does nothing, and says nothing.
		const clicked = await element!.evaluate((element) => {
			if (element.isConnected) (element as HTMLElement).click();
			return element.isConnected;
		});
		if (clicked) return;
	}
};
/**
 * Resolves once the next load of a page's data has all arrived, so that the server can be cut off
 * after it. Call this before whatever causes the load. Other pages' data, preloaded from their
 * links, doesn't count.
 */
export const reloaded = (path = '/') => {
	const data = `${path === '/' ? '' : path}/__data.json`;
	return page
		.waitForResponse((reply) => new URL(reply.url()).pathname === data)
		.then((reply) => reply.text());
};

export async function signIn(username: string) {
	await open('/sign-in');
	await page.type('input[name="login"]', username);
	await page.type('input[name="password"]', PASSWORD);
	await press('form button[type="submit"]');
	await see(title(today));
}

export interface Kept {
	owner?: { account: string | null };
	days?: { format: number; days: { day: string }[] };
	lists?: object;
}

/** Everything in the saved days' database. */
export const kept = (from = page) =>
	from.evaluate(
		() =>
			new Promise<Kept>((done) => {
				const opening = indexedDB.open('macronaut-offline');
				opening.onupgradeneeded = () => opening.result.createObjectStore('offline');
				opening.onsuccess = () => {
					const store = opening.result.transaction('offline').objectStore('offline');
					const keys = store.getAllKeys();
					const values = store.getAll();
					store.transaction.oncomplete = () => {
						opening.result.close();
						done(Object.fromEntries(keys.result.map((key, i) => [key, values.result[i]])));
					};
				};
			})
	);

/** Everyone's entries on the device, sent ones too until they're forgotten. */
export const queued = () =>
	page.evaluate(
		() =>
			new Promise<Waiting[]>((done) => {
				const opening = indexedDB.open('macronaut-waiting');
				opening.onupgradeneeded = () =>
					opening.result.createObjectStore('entries', { keyPath: 'id' });
				opening.onsuccess = () => {
					const all = opening.result.transaction('entries').objectStore('entries').getAll();
					all.onsuccess = () => {
						opening.result.close();
						done(all.result);
					};
				};
			})
	);

/** Waits until the page has had an answer for everything it was sending. */
export const allSent = () =>
	vi.waitFor(
		async () => expect((await queued()).map(({ state }) => state)).not.toContain('waiting'),
		{ timeout: 20_000, interval: 50 }
	);

/** Waits until the days are on the device, and what can be added. */
export const saved = () =>
	vi.waitFor(
		async () => {
			const { days, lists } = await kept();
			expect(days?.days).toHaveLength(7);
			expect(lists).toBeDefined();
		},
		{ timeout: 20_000, interval: 50 }
	);

/** Signs in, opens Today once, and waits for the days to be saved. */
export async function use(username = 'Ann') {
	await signIn(username);
	await saved();
}

/** Closes the app and opens it again, as if from the home screen. */
export async function reopen(path = '/', prepare?: (page: Page) => Promise<unknown>) {
	const old = page;
	page = await newPage();
	await old.close();
	await prepare?.(page);
	await open(path);
}

/** Cuts the device off, the service worker included. */
export async function disconnect() {
	const worker = await context.waitForTarget((target) => target.type() === 'service_worker');
	const session = await worker.createCDPSession();
	await session.send('Network.enable');
	await session.send('Network.emulateNetworkConditions', {
		offline: true,
		latency: 0,
		downloadThroughput: -1,
		uploadThroughput: -1
	});
	await page.setOfflineMode(true);
}

/** Puts someone else's session in this browser, without anyone signing out. */
export async function takeSessionOf(username: string) {
	const [ours, theirs] = [page, await chrome.createBrowserContext()];
	page = await theirs.newPage();
	await page.setViewport(PHONE);
	await signIn(username);
	const cookies = await theirs.cookies();
	await theirs.close();
	page = ours;
	await context.setCookie(...cookies);
}
