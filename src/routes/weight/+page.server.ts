import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { readUndoToken, undoToken } from '#lib/server/weight/undo.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import {
	addWeight,
	allWeights,
	findWeight,
	latestOfEachDay,
	removeWeight,
	restoreWeight
} from '#lib/server/weight/weights.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';
import { correct, missing, readWeight } from './form.ts';

export const load: PageServerLoad = ({ locals, cookies }) => {
	const db = getDb();
	const userId = locals.user!.id;
	const now = new Date();
	const { today, timeZone } = todayFor(db, userId, cookies.get(TIME_ZONE_COOKIE), now);
	const weights = allWeights(db, userId).map(({ id, kg, day, time, source }) => ({
		id,
		kg,
		day,
		time,
		source
	}));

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
		if (kg === undefined || Object.keys(problems).length > 0) {
			return fail(400, { on: 'add', problems });
		}

		addWeight(getDb(), { userId: locals.user!.id, kg, day, time, source: 'typed' });
		return { saved: true };
	},

	async save({ request, locals }) {
		const form = await request.formData();
		const id = String(form.get('id'));
		const problems = correct(locals.user!.id, id, form);
		if (problems) return fail(400, { on: id, problems });
		return { corrected: true };
	},

	/** Deletes straight away, and gives the page what it needs to undo that. */
	async remove({ request, locals }) {
		const id = String((await request.formData()).get('id'));
		const weight = findWeight(getDb(), locals.user!.id, id) ?? missing();
		removeWeight(getDb(), locals.user!.id, id);
		return { deleted: { kg: weight.kg, day: weight.day, undo: undoToken(weight) } };
	},

	async restore({ request, locals }) {
		const token = String((await request.formData()).get('undo'));
		const weight = readUndoToken(token, locals.user!.id);
		if (!weight) return fail(400, { notRestored: true });
		restoreWeight(getDb(), weight);
		return { restored: true };
	}
};

/** Such as 07:05. */
const timeIn = (timeZone: string, now: Date) =>
	now.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
