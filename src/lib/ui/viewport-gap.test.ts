import { readFileSync } from 'node:fs';
import type { Browser } from 'puppeteer-core';
import ts from 'typescript';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { openChrome } from '#lib/offline/testing.ts';
import { watchViewportGap } from './viewport-gap.ts';

const COVER = 'width=device-width, initial-scale=1, viewport-fit=cover';
const CONTAIN = 'width=device-width, initial-scale=1, viewport-fit=contain';

describe('the gap at the top of an open folding phone', () => {
	/** An installed app on its side, 82px short of its screen. */
	let phone: {
		standalone: boolean;
		displayMode: boolean;
		landscape: boolean;
		lvh: number;
		innerHeight: number;
		scale: number;
		visibility: string;
		field: { type?: string; tag: string } | null;
	};
	/** Every content the viewport tag has been given, and when. */
	let changes: [number, string][];
	let frames: (() => void)[];
	let dataset: { layoutHeld?: string };
	let page: EventTarget;
	let screen: EventTarget;
	let doc: EventTarget;
	let stop: () => void;
	let start: number;

	const frame = () => frames.splice(0).forEach((run) => run());
	const wait = (ms: number) => vi.advanceTimersByTime(ms);
	const turn = () => screen.dispatchEvent(new Event('change'));
	const show = (visibility: string) => {
		phone.visibility = visibility;
		doc.dispatchEvent(new Event('visibilitychange'));
	};

	beforeEach(() => {
		vi.useFakeTimers();
		start = Date.now();
		phone = {
			standalone: true,
			displayMode: false,
			landscape: true,
			lvh: 669,
			innerHeight: 587,
			scale: 1,
			visibility: 'visible',
			field: null
		};
		changes = [];
		frames = [];
		dataset = {};
		page = new EventTarget();
		screen = new EventTarget();
		doc = new EventTarget();
		let content = COVER;
		const tag = {
			get content() {
				return content;
			},
			set content(next: string) {
				content = next;
				changes.push([Date.now() - start, next]);
			}
		};

		vi.stubGlobal(
			'document',
			Object.assign(doc, {
				documentElement: { dataset, append: () => {} },
				createElement: () => ({
					style: {},
					getBoundingClientRect: () => ({ height: phone.lvh }),
					remove: () => {}
				}),
				querySelector: () => tag,
				querySelectorAll: () => []
			})
		);
		Object.defineProperties(doc, {
			visibilityState: { get: () => phone.visibility },
			activeElement: {
				get: () =>
					phone.field && {
						type: phone.field.type,
						matches: (selector: string) => selector === phone.field!.tag
					}
			}
		});
		vi.stubGlobal('navigator', {
			get standalone() {
				return phone.standalone;
			}
		});
		Object.defineProperty(screen, 'matches', { get: () => phone.landscape });
		vi.stubGlobal('matchMedia', (query: string) =>
			query.includes('orientation') ? screen : { matches: phone.displayMode }
		);
		vi.stubGlobal('visualViewport', {
			get scale() {
				return phone.scale;
			}
		});
		for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) {
			vi.stubGlobal(name, page[name].bind(page));
		}
		vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
		vi.stubGlobal('scrollTo', () => {});
		vi.stubGlobal('scrollX', 0);
		vi.stubGlobal('scrollY', 0);
		Object.defineProperty(globalThis, 'innerHeight', {
			configurable: true,
			get: () => phone.innerHeight
		});
		stop = watchViewportGap();
	});

	afterEach(() => {
		stop();
		vi.useRealTimers();
		vi.unstubAllGlobals();
		Reflect.deleteProperty(globalThis, 'innerHeight');
	});

	test.each([
		['a turn', turn],
		['an orientation change', () => page.dispatchEvent(new Event('orientationchange'))],
		['a return to the app', () => (show('hidden'), show('visible'))]
	])('nudges the viewport a second after %s, for two frames', (_, happen) => {
		happen();
		wait(999);
		expect(changes).toEqual([]);

		wait(1);
		expect(changes).toEqual([[1000, CONTAIN]]);
		frame();
		expect(changes).toHaveLength(1);
		frame();
		expect(changes.map(([, content]) => content)).toEqual([CONTAIN, COVER]);
	});

	test('works when installed is told by the display mode', () => {
		phone.standalone = false;
		phone.displayMode = true;

		turn();
		wait(1000);

		expect(changes).toHaveLength(1);
	});

	test.each([
		['there is no shortfall', () => (phone.innerHeight = 669)],
		['the shortfall is only 1px', () => (phone.innerHeight = 668)],
		['the app is in a browser tab', () => (phone.standalone = false)],
		['the phone is upright', () => (phone.landscape = false)],
		['a keyboard is open for a field', () => (phone.field = { tag: 'input', type: 'search' })],
		['a keyboard is open for a text area', () => (phone.field = { tag: 'textarea' })],
		['the page is zoomed', () => (phone.scale = 1.5)]
	])('leaves the viewport alone when %s', (_, arrange) => {
		arrange();

		turn();
		wait(5000);

		expect(changes).toEqual([]);
	});

	test('nudges with the focus on something that brings up no keyboard', () => {
		phone.field = { tag: 'input', type: 'checkbox' };

		turn();
		wait(1000);

		expect(changes).toHaveLength(1);
	});

	test('nudges once for each turn, however many events it brings', () => {
		turn();
		page.dispatchEvent(new Event('orientationchange'));
		wait(1000);
		frame();
		frame();
		// The shortfall is still there.
		wait(10_000);
		expect(changes).toHaveLength(2);

		turn();
		wait(1000);
		expect(changes).toHaveLength(3);
	});

	test('holds the layout until the page has settled, then asks for it again', () => {
		const resized = vi.fn(() => dataset.layoutHeld);
		page.addEventListener('resize', resized);

		turn();
		wait(1000);
		expect(dataset.layoutHeld).toBe('');
		frame();
		frame();
		wait(499);
		expect(dataset.layoutHeld).toBe('');
		expect(resized).not.toHaveBeenCalled();

		wait(1);
		expect(dataset.layoutHeld).toBeUndefined();
		expect(resized).toHaveReturnedWith(undefined);
	});
});

describe('a nudge in Chrome', () => {
	let chrome: Browser;
	beforeAll(async () => {
		chrome = await openChrome();
	}, 30_000);
	afterAll(async () => {
		await chrome?.close();
	});

	test('keeps what was typed and where everything was scrolled to', async () => {
		const page = await chrome.newPage();
		await page.setViewport({ width: 951, height: 669 });
		await page.setContent(`<meta name="viewport" content="${COVER}">
			<style>
				.side { height: 200px; overflow-y: auto; }
				.side > div { height: 1000px; }
				body { height: 2000px; }
			</style>
			<input><div class="side" id="day"><div></div></div><div class="side" id="main"><div></div></div>`);
		const source = ts.transpileModule(readFileSync('src/lib/ui/viewport-gap.ts', 'utf8'), {
			compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext }
		}).outputText;
		await page.addScriptTag({
			type: 'module',
			content: `${source}
				Object.defineProperty(navigator, 'standalone', { value: true });
				Object.defineProperty(window, 'innerHeight', { value: 587 });
				// Chrome has no such fault, so the nudge loses the scroll positions here by hand.
				const tag = document.querySelector('meta[name="viewport"]');
				new MutationObserver(() => {
					if (!tag.content.includes('contain')) return;
					for (const side of document.querySelectorAll('.side')) side.scrollTop = 0;
					scrollTo(0, 0);
					window.nudged = true;
				}).observe(tag, { attributes: true });
				watchViewportGap();`
		});
		await page.type('input', 'porridge');
		await page.evaluate(() => {
			(document.activeElement as HTMLElement).blur();
			document.querySelector('#day')!.scrollTop = 120;
			document.querySelector('#main')!.scrollTop = 340;
			scrollTo(0, 90);
			dispatchEvent(new Event('orientationchange'));
		});

		await page.waitForFunction(
			() => 'nudged' in window && !('layoutHeld' in document.documentElement.dataset),
			{ timeout: 5000 }
		);

		expect(
			await page.evaluate(() => ({
				typed: document.querySelector('input')!.value,
				day: document.querySelector('#day')!.scrollTop,
				main: document.querySelector('#main')!.scrollTop,
				page: scrollY,
				tag: document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!.content
			}))
		).toEqual({ typed: 'porridge', day: 120, main: 340, page: 90, tag: COVER });
	}, 30_000);
});
