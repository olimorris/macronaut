import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/**
 * Saved meals are in Foods. Without a connection this address still works, and shows
 * `SavedMeals.svelte`, which logs the ones on the device.
 */
export const load: PageServerLoad = () => redirect(307, '/foods?show=meals');
