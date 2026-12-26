import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import Page from './+page.svelte';

test('Settings has only the Appearance choices, and a close button that goes home', () => {
	const { body } = render(Page, { props: { data: { username: 'Ann' } } });
	const inputs = body.match(/<(input|select|textarea)\b[^>]*>/g)!;
	const close = body.match(/<a [^>]*aria-label="Close settings"[^>]*>/)![0];

	expect(body).toMatch(/<h1[^>]*>Settings<\/h1>/);
	expect(body).toMatch(/role="radiogroup" aria-label="Appearance"/);
	expect(inputs.map((input) => input.match(/ value="([^"]+)"/)?.[1])).toEqual([
		'light',
		'dark',
		'device'
	]);
	expect(close).toContain('href="/"');
});
