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

test("every colour in the mockups' README is a token, with its values", () => {
	const readme = readFileSync('docs/mockups/v2/README.md', 'utf8');
	const table = [...readme.matchAll(/^\| `--(\w+)` \| `(#\w+)` \| `(#\w+)` \|/gm)].map(
		([, name, light, dark]) => [name, { light: light.toLowerCase(), dark: dark.toLowerCase() }]
	);

	expect(table).toHaveLength(26);
	expect(Object.fromEntries(colours)).toMatchObject(Object.fromEntries(table));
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
