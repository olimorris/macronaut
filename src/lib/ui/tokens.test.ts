import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync('src/app.css', 'utf8');

const colours = new Map(
	[...css.matchAll(/--color-([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(
		([, name, light, dark]) => [name, { light, dark }]
	)
);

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
	['accent', 'tint'],
	['on-accent', 'accent']
];

describe.each(['light', 'dark'] as const)('%s theme', (theme) => {
	test.each(pairs)('%s text on %s has a contrast of at least 4.5:1', (text, background) => {
		const [lower, higher] = [text, background]
			.map((name) => luminance(colours.get(name)![theme]))
			.sort((a, b) => a - b);

		expect((higher + 0.05) / (lower + 0.05)).toBeGreaterThanOrEqual(4.5);
	});
});

test("the browser's bars are the colour of the page", () => {
	const html = readFileSync('src/app.html', 'utf8');
	const bars = [...html.matchAll(/data-theme="(\w+)"\s+media="[^"]+"\s+content="(#\w+)"/g)];

	expect(Object.fromEntries(bars.map(([, theme, colour]) => [theme, colour]))).toEqual(
		colours.get('bg')
	);
});
