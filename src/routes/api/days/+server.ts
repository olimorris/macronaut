import { json } from '@sveltejs/kit';
import { FORMAT, type DaysReply } from '#lib/offline/format.ts';
import { getDb } from '#lib/server/db/index.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { loadLastWeek } from '#lib/server/offline/days.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { RequestHandler } from './$types';

/** The last 7 days in full. The service worker keeps them for when there's no connection. */
export const GET: RequestHandler = ({ locals, cookies }) => {
	const db = getDb();
	const { id } = locals.user!;
	const now = todayFor(db, id, cookies.get(TIME_ZONE_COOKIE));
	return json({ format: FORMAT, days: loadLastWeek(db, id, now) } satisfies DaysReply);
};
