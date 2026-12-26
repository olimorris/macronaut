import { render } from 'svelte/server';
import { describe, expect, test, vi } from 'vitest';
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
	test('links to Today and Add food, adding to the day on screen', () => {
		expect(column('/')).toEqual([
			['/', 'Today', true],
			['/add?day=2026-12-20', 'Add food', false]
		]);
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
