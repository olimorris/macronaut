import type { PageRouteId } from '$app/types';

export interface NavLink {
	href: PageRouteId;
	label: string;
	/** Where the link shows. */
	/** "column" is the navigation column of a folding phone, whose links need an `icon`. */
	places: ('sidebar' | 'bottom-bar' | 'column')[];
	icon?: 'today' | 'add' | 'scan';
	/** The filled style in the middle of the bottom bar, as for "Add food" in the mockups. */
	prominent?: boolean;
	/** Its address gets the day on screen, to add to. */
	takesDay?: boolean;
	/** The only page it shows on. */
	onlyOn?: PageRouteId;
	/** It's hidden without a connection. */
	online?: boolean;
}

/** On a phone, Settings is reached from the header button, not the bottom bar. */
export const settingsLink: NavLink = { href: '/settings', label: 'Settings', places: ['sidebar'] };

/** Every navigation link, in the order shown. */
export const links: NavLink[] = [
	{ href: '/', label: 'Today', places: ['sidebar', 'bottom-bar', 'column'], icon: 'today' },
	{ href: '/foods', label: 'Foods', places: ['sidebar'] },
	{ href: '/recipes', label: 'Recipes', places: ['sidebar'] },
	{ href: '/weight', label: 'Weight', places: ['sidebar'] },
	{
		href: '/add',
		label: 'Add food',
		places: ['bottom-bar', 'column'],
		prominent: true,
		icon: 'add',
		takesDay: true
	},
	{
		href: '/scan',
		label: 'Scan',
		places: ['bottom-bar', 'column'],
		icon: 'scan',
		takesDay: true,
		onlyOn: '/',
		online: true
	},
	settingsLink
];

/** Pages whose mockup has no bottom bar. */
export const pagesWithoutBottomBar: PageRouteId[] = [
	'/add',
	'/foods/new',
	'/foods/[source]/[id]',
	'/meals',
	'/meals/new',
	'/meals/[id]',
	'/recipes/new',
	'/recipes/[id]',
	'/recipes/[id]/edit',
	'/scan',
	'/settings',
	'/today/entry/[id]',
	'/weight/[id]'
];

/** The links that show in a place, on the current page. */
export const linksIn = (
	links: NavLink[],
	place: NavLink['places'][number],
	current: string | null,
	offline: boolean
) =>
	links.filter(
		(link) =>
			link.places.includes(place) &&
			(!link.onlyOn || link.onlyOn === current) &&
			!(link.online && offline)
	);

/** The query that makes "Add food" or "Scan" add to the day on screen, given that day. */
export const dayQuery = (day: string | null | undefined) => (day ? (`?day=${day}` as const) : '');
