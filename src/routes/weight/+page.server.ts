import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import { addWeight, allWeights, latestOfEachDay } from '#lib/server/weight/weights.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';
import { readWeight } from './form.ts';

export const load: PageServerLoad = ({ locals, cookies }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = new Date();
	const { today, timeZone } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE), now);
	const weights = allWeights(db, userId).map(({ id, kg, day, time }) => ({ id, kg, day, time }));

	return {
		timeZone,
		now: { day: today, time: timeIn(timeZone ?? 'UTC', now) },
		unit: weightUnit(db, userId),
		weights,
		chart: latestOfEachDay(weights).map(({ day, kg }) => ({ day, kg }))
	};
};

export const actions: Actions = {
	async add({ request, locals }) {
		const { problems, weight } = readWeight(await request.formData());
		const { kg, day, time } = weight;
		if (kg === undefined) problems.weight = 'Enter a weight above 0.';
		if (kg === undefined || Object.keys(problems).length > 0) return fail(400, { problems });

		addWeight(getDb(), { userId: locals.user!.id, kg, day, time, source: 'typed' });
		return { saved: true };
	}
};

/** Such as 07:05. */
const timeIn = (timeZone: string, now: Date) =>
	now.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
