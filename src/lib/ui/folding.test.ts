import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';

/** The script in app.html that picks a folding phone's layout. */
const script = [
	...readFileSync('src/app.html', 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)
].find(([, code]) => code.includes('dataset.layout'))![1];

/** A page of a size, with a right-hand safe area, running the script. */
function open(width: number, height: number, right = 0) {
	const size = { width, height, right };
	const dataset: { layout?: string; layoutHeld?: string } = {};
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
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: [...query.matchAll(/\((min|max)-(width|height): ([\d.]+)px\)/g)].every(
			([, end, side, px]) => {
				const length = size[side as 'width' | 'height'];
				return end === 'min' ? length >= Number(px) : length <= Number(px);
			}
		)
	}));
	vi.stubGlobal('getComputedStyle', () => ({ paddingRight: `${size.right}px` }));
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
