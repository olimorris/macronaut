import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync('src/app.css', 'utf8');

const colours = new Map(
	[...css.matchAll(/--color-([\w-]+): light-dark\((#\w{6,8}), (#\w{6,8})\)/g)].map(
		([, name, light, dark]) => [name, { light, dark }]
	)
);

// The names from before the mockups' own, which point at another colour.
for (const [, old, name] of css.matchAll(/--color-([\w-]+): var\(--color-([\w-]+)\)/g)) {
	colours.set(old, colours.get(name)!);
}

/** The colours in the mockups' README, copied because docs/mockups isn't in git. */
const mockups = {
	bg: { light: '#f1f6f3', dark: '#120e26' },
	card: { light: '#ffffff', dark: '#1d1739' },
	text: { light: '#10201a', dark: '#f5f2ff' },
	quiet: { light: '#4f6158', dark: '#b7aed6' },
	line: { light: '#dbe6e0', dark: '#352c5c' },
	main: { light: '#0b7a4e', dark: '#b7a3ff' },
	tint: { light: '#ddf3e7', dark: '#30265e' },
	add: { light: '#ff7f50', dark: '#ff8a6b' },
	onadd: { light: '#2e0e04', dark: '#2e0e04' },
	protein: { light: '#c2387a', dark: '#ff8dbb' },
	carbs: { light: '#a86400', dark: '#ffc35f' },
	fat: { light: '#2b6fd1', dark: '#7fbaff' },
	track: { light: '#e3ece7', dark: '#372e60' },
	bar: { light: '#93afa1', dark: '#6e629e' },
	hero1: { light: '#d3f6e0', dark: '#2a1e6b' },
	hero2: { light: '#a6e6c4', dark: '#4a35a3' },
	tile: { light: '#ffffffb8', dark: '#ffffff1c' },
	field: { light: '#7c9186', dark: '#8478b4' },
	danger: { light: '#b3261e', dark: '#ff9c94' },
	warn: { light: '#fff1d6', dark: '#3f3018' },
	toast: { light: '#10201a', dark: '#f5f2ff' },
	ontoast: { light: '#ffffff', dark: '#1d1739' },
	toastmain: { light: '#8fe3ba', dark: '#4b2fbf' },
	kcal1: { light: '#ff9a62', dark: '#ffb27d' },
	kcal2: { light: '#e2453f', dark: '#ff6b5e' },
	groove: { light: '#ffffff', dark: '#ffffff2e' }
};

test('every colour in the mockups is a token, with its values', () => {
	expect(Object.fromEntries(colours)).toMatchObject(mockups);
	// The card shadow is a whole box-shadow, so its colours are inside it.
	expect(css.replace(/\s+/g, ' ')).toContain(
		'--color-shadow: 0 1px 2px light-dark(#10201a0f, transparent), 0 6px 20px light-dark(#10201a0d, transparent);'
	);
});

test('the shared components have no colours of their own', () => {
	const files = readdirSync('src/lib/ui').filter((file) => file.endsWith('.svelte'));
	const own = files.filter((file) => {
		const styles = readFileSync(`src/lib/ui/${file}`, 'utf8').replace(/&#\w+;/g, '');
		return /#[\da-f]{3,8}\b|\b(rgba?|hsla?|oklch|color-mix)\(|: (white|black)\b/i.test(styles);
	});

	expect(own).toEqual(['Logo.svelte']);
});

/** WCAG relative luminance. */
function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
		return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Every text colour and background the components put together. */
const pairs = [
	['text', 'bg'],
	['text', 'soft'],
	['quiet', 'bg'],
	['quiet', 'soft'],
	['accent', 'bg'],
	['accent', 'soft'],
	['accent', 'tint'],
	['on-accent', 'accent'],
	['text', 'card'],
	['quiet', 'card'],
	['main', 'bg'],
	['main', 'card'],
	['danger', 'bg'],
	['danger', 'card'],
	// Segmented controls, the stepper, and buttons that aren't available.
	['text', 'track'],
	['quiet', 'track'],
	// Soft buttons, selected chips and the current link.
	['main', 'tint'],
	['text', 'tint'],
	['onadd', 'add'],
	['ontoast', 'toast'],
	['toastmain', 'toast'],
	['text', 'warn']
];

describe.each(['light', 'dark'] as const)('%s theme', (theme) => {
	test.each(pairs)('%s text on %s has a contrast of at least 4.5:1', (text, background) => {
		const [lower, higher] = [text, background]
			.map((name) => luminance(colours.get(name)![theme]))
			.sort((a, b) => a - b);

		expect((higher + 0.05) / (lower + 0.05)).toBeGreaterThanOrEqual(4.5);
	});
});

test('an installed app opens in the colour of the light page', () => {
	const manifest = JSON.parse(readFileSync('static/manifest.webmanifest', 'utf8'));

	expect([manifest.background_color, manifest.theme_color]).toEqual(
		Array(2).fill(colours.get('bg')!.light)
	);
});

test("the browser's bars are the colour of the page", () => {
	const html = readFileSync('src/app.html', 'utf8');
	const bars = [...html.matchAll(/data-theme="(\w+)"\s+media="[^"]+"\s+content="(#\w+)"/g)];

	expect(Object.fromEntries(bars.map(([, theme, colour]) => [theme, colour]))).toEqual(
		colours.get('bg')
	);
});
