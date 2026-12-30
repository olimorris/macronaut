import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { connection } from '#lib/offline/connection.svelte.ts';
import BottomBar from './BottomBar.svelte';
import DayHeader from './DayHeader.svelte';
import { pagesWithoutBottomBar } from './navigation.ts';
import SideColumn from './SideColumn.svelte';
import Sidebar from './Sidebar.svelte';

vi.mock('$app/state', () => ({
	page: { data: { day: '2026-12-20' }, error: null, url: new URL('http://localhost/') }
}));

const PLACES = { 'bottom bar': BottomBar, 'side strip': SideColumn, sidebar: Sidebar };
type Place = keyof typeof PLACES;

/** Each link's name as a screen reader says it, its address, and whether it's the current page. */
const linksOf = (place: Place, current: string) =>
	[...render(PLACES[place], { props: { current } }).body.matchAll(/<a\s([^>]*)>(.*?)<\/a>/gs)]
		// The sidebar also links to the version and commit, which `Version.test.ts` covers.
		.filter(([, attributes]) => !attributes.includes('href="https://github.com/'))
		.map(([, attributes, inside]) => ({
			name: attributes.match(/aria-label="([^"]*)"/)?.[1] ?? inside.replace(/<[^>]*>/g, '').trim(),
			href: attributes.match(/href="([^"]*)"/)?.[1],
			current: attributes.includes('aria-current="page"'),
			off: attributes.includes('aria-disabled="true"')
		}));
const names = (place: Place, current: string) => linksOf(place, current).map(({ name }) => name);
const hrefs = (place: Place, current: string) => linksOf(place, current).map(({ href }) => href);

beforeEach(() => {
	connection.offline = false;
});
afterEach(() => {
	connection.offline = false;
});

test.each([
	['bottom bar', ['Today', 'Foods', 'Add food', 'Scan', 'Settings']],
	['side strip', ['Today', 'Scan', 'Add food']],
	['sidebar', ['Add food', 'Today', 'Foods', 'Weight', 'Settings']]
] as const)('the %s has the same links on every page, in order', (place, expected) => {
	for (const current of ['/', '/foods', '/settings', '/weight']) {
		expect(names(place, current)).toEqual(expected);
	}
});

test('only the current page is marked', () => {
	for (const place of Object.keys(PLACES) as Place[]) {
		const marked = linksOf(place, '/').filter(({ current }) => current);
		expect(marked).toMatchObject([{ name: 'Today' }]);
	}
	expect(linksOf('side strip', '/add').filter(({ current }) => current)).toMatchObject([
		{ name: 'Add food' }
	]);
	expect(linksOf('side strip', '/settings').some(({ current }) => current)).toBe(false);
});

describe('from a screen that shows a day', () => {
	test('Add food and Scan are for that day', () => {
		const [add, scan] = ['/add?day=2026-12-20', '/scan?day=2026-12-20'];

		expect(hrefs('bottom bar', '/')).toEqual(['/', '/foods', add, scan, '/settings']);
		expect(hrefs('side strip', '/')).toEqual(['/', scan, add]);
		expect(hrefs('sidebar', '/')[0]).toBe(add);
	});

	test.each(['/add', '/scan'])('so are the ones on %s', (current) => {
		expect(hrefs('side strip', current)).toEqual([
			'/',
			'/scan?day=2026-12-20',
			'/add?day=2026-12-20'
		]);
	});

	test('from any other, they are for today', () => {
		expect(hrefs('bottom bar', '/settings')).toEqual(['/', '/foods', '/add', '/scan', '/settings']);
		expect(hrefs('side strip', '/settings')).toEqual(['/', '/scan', '/add']);
		expect(hrefs('sidebar', '/settings')[0]).toBe('/add');
	});
});

test.each(['bottom bar', 'side strip'] as const)(
	'without a connection, Scan stays in the %s but cannot be opened, and says why',
	(place) => {
		connection.offline = true;

		expect(linksOf(place, '/').filter(({ off }) => off)).toEqual([
			{ name: 'Scan, needs a connection', href: undefined, current: false, off: true }
		]);
	}
);

test('Settings has the bottom bar, and the screens with their own way back do not', () => {
	expect(pagesWithoutBottomBar).not.toContain('/settings');
	expect(pagesWithoutBottomBar).toEqual(
		expect.arrayContaining([
			'/add',
			'/scan',
			'/meals',
			'/today/entry/[id]',
			'/weight/[id]',
			'/settings/connections',
			'/settings/connections/apps/[id]',
			'/settings/connections/new-app',
			'/settings/export',
			'/settings/food-data',
			'/settings/password',
			'/settings/people',
			'/settings/people/[id]/remove',
			'/settings/two-factor',
			'/settings/two-factor/recovery-codes',
			'/settings/two-factor/turn-off',
			'/settings/username'
		])
	);
});

test('the date has a Settings button beside it, for the layouts with the side strip', () => {
	const props = {
		day: '2026-12-20',
		today: '2026-12-20',
		previous: '2026-12-19',
		next: '2026-12-21'
	};

	expect(render(DayHeader, { props }).body).toMatch(/href="\/settings" aria-label="Settings"/);
});
