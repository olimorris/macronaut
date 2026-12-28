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

test.each([false, true])('asks for a code only from someone with 2FA on: %s', (twoFactor) => {
	const data = { appName: 'Claude', permissions: [], query: '', twoFactor };

	const { body } = render(Page, { props: { data } as never });

	expect(body).toContain('Your password');
	expect(body.includes('name="code"')).toBe(twoFactor);
});
