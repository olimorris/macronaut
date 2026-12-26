import { render } from 'svelte/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { connection } from '#lib/offline/connection.svelte.ts';
import BottomBar from './BottomBar.svelte';
import { links } from './navigation';
import SideColumn from './SideColumn.svelte';

vi.mock('$app/state', () => ({
	page: { data: { day: '2026-12-20' }, error: null, url: new URL('http://localhost/') }
}));

/** Each link's address, name, and whether it's marked as the current page. */
const column = (current: string) =>
	[...render(SideColumn, { props: { links, current } }).body.matchAll(/<a\s[^>]*>/g)].map(
		([tag]) => [
			tag.match(/href="([^"]*)"/)![1],
			tag.match(/aria-label="([^"]*)"/)![1],
			tag.includes('aria-current="page"')
		]
	);

describe('the navigation column of a folding phone', () => {
	afterEach(() => {
		connection.offline = false;
	});

	test('on Today it links to Add food and Scan, for the day on screen', () => {
		expect(column('/')).toEqual([
			['/', 'Today', true],
			['/add?day=2026-12-20', 'Add food', false],
			['/scan?day=2026-12-20', 'Scan', false]
		]);
	});

	test('the bottom bar of a phone does too', () => {
		const { body } = render(BottomBar, { props: { links, current: '/' } });

		expect([...body.matchAll(/href="([^"]*)"/g)].map(([, href]) => href)).toEqual([
			'/',
			'/add?day=2026-12-20',
			'/scan?day=2026-12-20'
		]);
	});

	test('Scan is hidden without a connection', () => {
		connection.offline = true;
		const bar = render(BottomBar, { props: { links, current: '/' } }).body;

		expect(column('/').map(([, label]) => label)).toEqual(['Today', 'Add food']);
		expect(bar).not.toContain('/scan');
	});

	test.each([
		['/add', true],
		['/scan', false]
	])('on %s it still adds to the day on screen', (current, marked) => {
		expect(column(current)[1]).toEqual(['/add?day=2026-12-20', 'Add food', marked]);
	});

	test('on a screen without a day it adds to today', () => {
		expect(column('/settings')).toEqual([
			['/', 'Today', false],
			['/add', 'Add food', false]
		]);
	});
});
