import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import Page from './+page.svelte';

test('says that what the app reads, weight included, goes to the AI company', () => {
	const data = {
		appName: 'Claude',
		returnsTo: 'claude.ai',
		username: 'Ann',
		permissions: [],
		query: ''
	};

	const body = render(Page, { props: { data } as never }).body.replace(/\s+/g, ' ');

	expect(body).toContain(
		'What it reads, your weight included, is sent to the company that runs its AI.'
	);
});
