import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import Button from './Button.svelte';
import Switch from './Switch.svelte';
import TextField from './TextField.svelte';

test.each([
	['button', {}],
	['link', { href: '/settings' as const }]
])('an outlined %s keeps the aria-label it is given', (_, props) => {
	const children = createRawSnippet(() => ({ render: () => '<svg></svg>' }));
	const { body } = render(Button, {
		props: { variant: 'outlined', 'aria-label': 'Scan barcode', children, ...props }
	});

	expect(body).toContain('aria-label="Scan barcode"');
});

test('a switch is a named group with only the current option selected', () => {
	const { body } = render(Switch, {
		props: {
			label: 'Main number',
			options: [
				{ value: 'left', label: 'Left' },
				{ value: 'eaten', label: 'Eaten' }
			],
			value: 'eaten'
		}
	});
	const radios = body.match(/<input[^>]*>/g)!;

	expect(body).toMatch(/role="radiogroup" aria-label="Main number"/);
	expect(radios.map((radio) => /\bchecked\b/.test(radio))).toEqual([false, true]);
	// Arrow keys only move between radios that share a name.
	expect(new Set(radios.map((radio) => radio.match(/ name="([^"]+)"/)![1])).size).toBe(1);
});

test.each(['search', 'row'] as const)('the label of a %s field belongs to its input', (variant) => {
	const { body } = render(TextField, { props: { variant, label: 'Calories', value: '2400' } });
	const [, id, label] = body.match(/<label for="([^"]+)"[^>]*>([^<]+)</)!;
	const input = body.match(/<input[^>]*>/)![0];

	expect(label).toBe('Calories');
	expect(input).toContain(`id="${id}"`);
	expect(input).toContain('value="2400"');
});
