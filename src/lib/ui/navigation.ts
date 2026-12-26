import type { PageRouteId } from '$app/types';

export interface NavLink {
	href: PageRouteId;
	label: string;
	/** Where the link shows. */
	places: ('sidebar' | 'bottom-bar')[];
	/** The filled style in the middle of the bottom bar, as for "Add food" in the mockups. */
	prominent?: boolean;
}

/** On a phone, Settings is reached from the header button, not the bottom bar. */
export const settingsLink: NavLink = { href: '/settings', label: 'Settings', places: ['sidebar'] };

/** Every navigation link, in the order shown. */
export const links: NavLink[] = [
	{ href: '/', label: 'Today', places: ['sidebar', 'bottom-bar'] },
	{ href: '/foods', label: 'Foods', places: ['sidebar'] },
	{ href: '/recipes', label: 'Recipes', places: ['sidebar'] },
	{ href: '/add', label: 'Add food', places: ['bottom-bar'], prominent: true },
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
	'/today/entry/[id]'
];
