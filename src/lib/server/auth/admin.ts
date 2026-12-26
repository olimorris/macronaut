import { error } from '@sveltejs/kit';

/**
 * Refuses anyone but the admin. Call it first in every load function and action that's only for the
 * admin: a check on the page doesn't cover its actions.
 */
export function requireAdmin(locals: App.Locals) {
	if (locals.user?.role !== 'admin') error(403, 'Only the admin can do this');
	return locals.user;
}
