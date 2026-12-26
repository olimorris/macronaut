import { getDb } from '#lib/server/db/index.ts';
import { myFoods } from '#lib/server/foods/manage.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => myFoods(getDb(), locals.user!.id);
