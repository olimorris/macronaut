import type { PageRouteId } from '$app/types';

export interface NavLink {
	href: PageRouteId;
	label: string;
	/** Where the link shows. */
	/** "column" is the navigation column of a folding phone, whose links need an `icon`. */
	places: ('sidebar' | 'bottom-bar' | 'column')[];
	icon?: 'today' | 'add';
	/** The filled style in the middle of the bottom bar, as for "Add food" in the mockups. */
	prominent?: boolean;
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
		icon: 'add'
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

/** The query that makes "Add food" add to the day on screen, given that day. */
export const dayQuery = (day: string | null | undefined) => (day ? (`?day=${day}` as const) : '');
