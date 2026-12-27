import { getDb } from '#lib/server/db/index.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { PageServerLoad } from './$types';

/** The food is only on the person's device, so all this can say is whose device it should be. */
export const load: PageServerLoad = ({ locals, cookies }) => ({
	account: String(locals.user!.id),
	...todayFor(getDb(), locals.user!.id, cookies.get(TIME_ZONE_COOKIE))
});
