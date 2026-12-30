import { getDb } from '#lib/server/db/index.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { PageServerLoad } from './$types';

/** The food is only on the person's device, so all this can say is whose device it should be. */
export const load: PageServerLoad = ({ locals, cookies }) => ({
	account: String(locals.user!.id),
	foodUnit: foodUnit(getDb(), locals.user!.id),
	...todayFor(getDb(), locals.user!.id, cookies.get(TIME_ZONE_COOKIE))
});
