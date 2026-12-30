import type { PageRouteId } from '$app/types';
import type { page } from '$app/state';
import { dayOnScreen } from './day-on-screen.ts';
import type { IconName } from './Icon.svelte';

export interface NavLink {
	href: PageRouteId;
	label: string;
	icon: IconName;
	/** The coral button. */
	prominent?: boolean;
	/** Its address gets the day on screen, to add to. */
	takesDay?: boolean;
	/** It can't be opened without a connection. */
	online?: boolean;
}

/** `column` is the side strip of a folding phone, which only has room for icons. */
export type Place = 'sidebar' | 'bottom-bar' | 'column';

export const settingsLink: NavLink = { href: '/settings', label: 'Settings', icon: 'settings' };

/** Every navigation link. */
const links = {
	today: { href: '/', label: 'Today', icon: 'today' },
	foods: { href: '/foods', label: 'Foods', icon: 'foods' },
	weight: { href: '/weight', label: 'Weight', icon: 'weight' },
	add: { href: '/add', label: 'Add food', icon: 'plus', prominent: true, takesDay: true },
	scan: { href: '/scan', label: 'Scan', icon: 'scan', takesDay: true, online: true },
	settings: settingsLink
} satisfies Record<string, NavLink>;

/** The links in each place, in the order shown. */
const places: Record<Place, (keyof typeof links)[]> = {
	'bottom-bar': ['today', 'foods', 'add', 'scan', 'settings'],
	column: ['today', 'scan', 'add'],
	sidebar: ['add', 'today', 'foods', 'weight', 'settings']
};

/** Pages without the bottom bar, as they have their own way back. */
export const pagesWithoutBottomBar: PageRouteId[] = [
	'/add',
	'/foods/new',
	'/foods/[source]/[id]',
	// Only without a connection, when saved meals can still be logged there.
	'/meals',
	'/meals/new',
	'/meals/[id]',
	'/oauth/authorize',
	'/recipes/new',
	'/recipes/[id]',
	'/recipes/[id]/edit',
	'/scan',
	'/settings/connections',
	'/settings/connections/apps/[id]',
	'/settings/connections/new-app',
	'/settings/connections/new-key',
	'/settings/connections/new-scale',
	'/settings/export',
	'/settings/food-data',
	'/settings/password',
	'/settings/people',
	'/settings/people/[id]/remove',
	'/settings/two-factor',
	'/settings/two-factor/recovery-codes',
	'/settings/two-factor/turn-off',
	'/settings/username',
	'/today/entry/[id]',
	'/today/waiting/[id]',
	'/weight/[id]'
];

/** The screens that show a day, which "Add food" and "Scan" add to. */
const DAY_SCREENS = ['/', '/add', '/scan'];

/** A place's links, as they are on the current page. */
export const linksIn = (
	place: Place,
	{ current, offline, page: open }: { current: string | null; offline: boolean; page: typeof page }
) =>
	places[place].map((name) => {
		const link: NavLink = links[name];
		const day = link.takesDay && DAY_SCREENS.some((id) => id === current) && dayOnScreen(open);
		return {
			...link,
			/** Put after its address. */
			query: day ? `?day=${day}` : '',
			current: link.href === current,
			/** True when it needs the connection that isn't there. */
			off: Boolean(link.online && offline)
		};
	});
