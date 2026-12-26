import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import Page from './+page.svelte';

test('the home page shows the name Macronaut', () => {
	const { body } = render(Page);

	expect(body).toContain('Macronaut');
});
