import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';

/** The script in app.html that picks a folding phone's layout. */
const script = [
	...readFileSync('src/app.html', 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)
].find(([, code]) => code.includes('dataset.layout'))![1];

/** How the page was opened: in a browser tab, or from the home screen, which has two ways to say so. */
type Opened = 'tab' | 'standalone' | 'display-mode';

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

/** A page of a size, with safe areas (a number is the right-hand one), running the script. */
function open(
	width: number,
	height: number,
	insets: number | Partial<typeof NO_INSETS> = 0,
	opened: Opened = 'tab'
) {
	const given = typeof insets === 'number' ? { right: insets } : insets;
	const size = { width, height, ...NO_INSETS, ...given };
	const dataset: { layout?: string; layoutHeld?: string; side?: string } = {};
	const root = {
		dataset,
		get clientWidth() {
			return size.width;
		},
		get clientHeight() {
			return size.height;
		},
		append: () => {}
	};
	const document = {
		documentElement: root,
		createElement: () => ({ style: {} }),
		activeElement: null as null | { matches: () => boolean }
	};
	let resized = () => {};

	vi.stubGlobal('document', document);
	vi.stubGlobal('navigator', { standalone: opened === 'standalone' });
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: query.includes('display-mode')
			? query === '(display-mode: standalone)' && opened === 'display-mode'
			: [...query.matchAll(/\((min|max)-(width|height): ([\d.]+)px\)/g)].every(
					([, end, side, px]) => {
						const length = size[side as 'width' | 'height'];
						return end === 'min' ? length >= Number(px) : length <= Number(px);
					}
				)
	}));
	vi.stubGlobal('getComputedStyle', () => ({
		paddingTop: `${size.top}px`,
		paddingRight: `${size.right}px`,
		paddingBottom: `${size.bottom}px`,
		paddingLeft: `${size.left}px`
	}));
	vi.stubGlobal('addEventListener', (_: string, listener: () => void) => (resized = listener));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
		}
	);
	new Function(script)();

	return {
		layout: () => dataset.layout,
		/** The layout, and the side its strip is on. */
		strip: () => [dataset.layout, dataset.side ?? 'right'],
		dataset,
		resize(next: Partial<typeof size>) {
			Object.assign(size, next);
			resized();
		},
		type: () => (document.activeElement = { matches: () => true })
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('the layout of a folding phone', () => {
	test.each([
		['closed', 466, 678, 84, 'column'],
		['open on its side', 951, 669, 84, 'split'],
		['open upright', 669, 867, 0, 'upright'],
		['an ordinary phone', 390, 844, 0, undefined],
		['an ordinary phone on its side', 844, 390, 47, undefined],
		['a desktop', 1280, 800, 0, undefined]
	])('%s', (_, width, height, right, layout) => {
		expect(open(width, height, right).layout()).toBe(layout);
	});

	test('follows the phone as it folds and unfolds', () => {
		const phone = open(466, 678, 84);

		phone.resize({ width: 951, height: 669 });
		expect(phone.layout()).toBe('split');
		phone.resize({ width: 669, height: 867, right: 0 });
		expect(phone.layout()).toBe('upright');
		phone.resize({ width: 390, height: 844 });
		expect(phone.layout()).toBeUndefined();
	});

	test('stays put when the on-screen keyboard makes the page shorter', () => {
		const phone = open(669, 867);

		phone.type();
		phone.resize({ height: 420 });

		expect(phone.layout()).toBe('upright');
	});

	test('holds its choice while the viewport is nudged, then chooses again', () => {
		const phone = open(951, 669, 84);

		phone.dataset.layoutHeld = '';
		phone.resize({ right: 0 });
		expect(phone.layout()).toBe('split');

		delete phone.dataset.layoutHeld;
		phone.resize({ right: 84 });
		expect(phone.layout()).toBe('split');
	});

	test('follows a fold made during a nudge once it ends', () => {
		const phone = open(951, 669, 84);

		phone.dataset.layoutHeld = '';
		phone.resize({ width: 466, height: 678 });
		expect(phone.layout()).toBe('split');

		delete phone.dataset.layoutHeld;
		phone.resize({});
		expect(phone.layout()).toBe('column');
	});
});

describe('half of an open folding phone', () => {
	const LEFT = { right: 0, bottom: 34 };
	const RIGHT = { right: 84, bottom: 34 };
	const onLeft = ['column', 'left'];
	const onRight = ['column', 'right'];

	test.each(['standalone', 'display-mode'] as const)(
		'the installed app has its strip on the outer edge (%s)',
		(opened) => {
			expect(open(469, 669, LEFT, opened).strip()).toEqual(onLeft);
			expect(open(469, 669, RIGHT, opened).strip()).toEqual(onRight);
		}
	);

	test.each<[string, number, number, Partial<typeof NO_INSETS>, Opened]>([
		['an ordinary phone', 390, 844, { top: 47, bottom: 34 }, 'standalone'],
		['the widest ordinary phone', 440, 956, { top: 62, bottom: 34 }, 'standalone'],
		['one that wide, but short', 440, 669, { bottom: 34 }, 'standalone'],
		['a phone on its side', 956, 440, { right: 62, bottom: 21, left: 62 }, 'standalone'],
		['a small phone on its side', 568, 320, { bottom: 21 }, 'standalone'],
		['a Safari tab', 469, 669, { bottom: 34 }, 'tab'],
		['a desktop window', 469, 669, {}, 'tab'],
		['an installed desktop window', 469, 669, {}, 'display-mode'],
		['a tablet in split view', 507, 768, { top: 24, bottom: 20 }, 'standalone'],
		['a taller page without a status bar', 507, 768, { bottom: 20 }, 'standalone'],
		['a page with a status bar', 507, 700, { top: 24, bottom: 20 }, 'standalone'],
		['a page with room on its left', 469, 669, { bottom: 34, left: 84 }, 'standalone']
	])('%s keeps the phone layout', (_, width, height, insets, opened) => {
		const { dataset } = open(width, height, insets, opened);
		expect(dataset).toEqual({});
	});

	test('a tablet keeps the layout of its size', () => {
		const insets = { top: 24, bottom: 20 };
		expect(open(744, 1133, insets, 'standalone').dataset).toEqual({ layout: 'upright' });
		expect(open(1024, 768, insets, 'standalone').dataset).toEqual({});
	});

	test('the strip follows the app from half to half, and to the whole screen', () => {
		const phone = open(469, 669, LEFT, 'standalone');

		phone.resize(RIGHT);
		expect(phone.strip()).toEqual(onRight);
		phone.resize(LEFT);
		expect(phone.strip()).toEqual(onLeft);
		phone.resize({ width: 951, ...RIGHT });
		expect(phone.strip()).toEqual(['split', 'right']);
		phone.resize({ width: 469, ...LEFT });
		expect(phone.strip()).toEqual(onLeft);
		phone.resize({ width: 390, height: 844 });
		expect(phone.dataset).toEqual({});
	});

	test.each([
		['a shorter page', { height: 380 }],
		['no home bar', { bottom: 0 }],
		['both', { height: 380, bottom: 0 }]
	])('the keyboard leaves the strip on the left: %s', (_, change) => {
		const phone = open(469, 669, LEFT, 'standalone');

		phone.type();
		phone.resize(change);
		expect(phone.strip()).toEqual(onLeft);
		// It can close in two steps, the page first.
		phone.resize({ height: 669 });
		expect(phone.strip()).toEqual(onLeft);
		phone.resize({ bottom: 34 });
		expect(phone.strip()).toEqual(onLeft);
	});

	test.each([
		['at the full height', {}],
		['with the page made shorter', { height: 380, bottom: 0 }]
	])('swapping halves while typing still moves the strip, %s', (_, change) => {
		const phone = open(469, 669, LEFT, 'standalone');

		phone.type();
		phone.resize(change);
		phone.resize({ right: 84 });
		expect(phone.strip()).toEqual(onRight);
	});

	const SHORT = [
		['with the page made shorter and no home bar', { height: 380, bottom: 0 }],
		['with the page made shorter', { height: 380 }],
		['at the full height without a home bar', { bottom: 0 }]
	] as const;

	test.each(SHORT)('moving to the left half while typing moves the strip, %s', (_, keyboard) => {
		const phone = open(469, 669, RIGHT, 'standalone');

		phone.type();
		phone.resize(keyboard);
		phone.resize({ right: 0 });
		expect(phone.strip()).toEqual(onLeft);
		// The keyboard closes in two steps, the page first.
		phone.resize({ height: 669 });
		expect(phone.strip()).toEqual(onLeft);
		phone.resize({ bottom: 34 });
		expect(phone.strip()).toEqual(onLeft);
	});

	test.each(SHORT)('the strip then follows the app back to the right, %s', (_, keyboard) => {
		const phone = open(469, 669, RIGHT, 'standalone');

		phone.type();
		phone.resize(keyboard);
		phone.resize({ right: 0 });
		phone.resize({ right: 84 });
		expect(phone.strip()).toEqual(onRight);
	});

	test.each(SHORT)('the keyboard leaves the strip on the right, %s', (_, keyboard) => {
		const phone = open(469, 669, RIGHT, 'standalone');

		phone.type();
		phone.resize(keyboard);
		expect(phone.strip()).toEqual(onRight);
		phone.resize({ height: 669 });
		expect(phone.strip()).toEqual(onRight);
		phone.resize({ bottom: 34 });
		expect(phone.strip()).toEqual(onRight);
	});

	test.each(SHORT)('a browser tab never has its strip on the left, %s', (_, keyboard) => {
		const phone = open(469, 669, RIGHT);

		phone.type();
		phone.resize(keyboard);
		phone.resize({ right: 0 });
		expect(phone.dataset.side).toBeUndefined();
		phone.resize({ height: 669 });
		expect(phone.dataset.side).toBeUndefined();
		phone.resize({ bottom: 34 });
		expect(phone.dataset.side).toBeUndefined();
	});

	test('the side is held while the viewport is nudged, then chosen again', () => {
		const phone = open(469, 669, LEFT, 'standalone');

		phone.dataset.layoutHeld = '';
		phone.resize(RIGHT);
		expect(phone.strip()).toEqual(onLeft);
		delete phone.dataset.layoutHeld;
		phone.resize({});
		expect(phone.strip()).toEqual(onRight);

		phone.dataset.layoutHeld = '';
		phone.resize(LEFT);
		expect(phone.strip()).toEqual(onRight);
		delete phone.dataset.layoutHeld;
		phone.resize({});
		expect(phone.strip()).toEqual(onLeft);
	});
});
