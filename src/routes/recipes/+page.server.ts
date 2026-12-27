import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Recipes are in Foods. */
export const load: PageServerLoad = () => redirect(307, '/foods?show=recipes');
