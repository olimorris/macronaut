import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readAppearance, setAppearance } from './appearance';

/** The script in app.html that applies the choice before the first paint. */
const startUp = readFileSync('src/app.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)![1];

let dataset: { theme?: string };
/** The colours of the browser's bars, one for each theme. */
let bars: { media: string; dataset: { theme: string } }[];

/** Opens the page afresh, as a reload does, keeping what's in storage. */
function reload() {
	dataset = {};
	bars = ['light', 'dark'].map((theme) => ({
		media: `(prefers-color-scheme: ${theme})`,
		dataset: { theme }
	}));
	vi.stubGlobal('document', { documentElement: { dataset }, querySelectorAll: () => bars });
	new Function(startUp)();
}

function stubStorage(saved: Record<string, string> = {}) {
	const items = new Map(Object.entries(saved));
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => items.set(key, value)
	});
}

beforeEach(() => {
	stubStorage();
	reload();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

test('starts on Match device', () => {
	expect(readAppearance()).toBe('device');
	expect(dataset.theme).toBeUndefined();
});

test.each(['light', 'dark'] as const)('%s applies straight away and after a reload', (choice) => {
	setAppearance(choice);
	expect(dataset.theme).toBe(choice);

	reload();
	expect(dataset.theme).toBe(choice);
	expect(readAppearance()).toBe(choice);
});

test('going back to Match device drops the fixed theme, now and after a reload', () => {
	setAppearance('dark');
	setAppearance('device');
	expect(dataset.theme).toBeUndefined();

	reload();
	expect(dataset.theme).toBeUndefined();
	expect(readAppearance()).toBe('device');
});

test('a saved value it does not know counts as Match device', () => {
	stubStorage({ appearance: 'sepia' });
	reload();

	expect(readAppearance()).toBe('device');
	expect(dataset.theme).toBeUndefined();
});

test('with storage blocked, the page still opens and a choice still applies', () => {
	const blocked = () => {
		throw new Error('Storage is blocked');
	};
	vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });

	reload();
	expect(readAppearance()).toBe('device');

	setAppearance('dark');
	expect(dataset.theme).toBe('dark');
});
