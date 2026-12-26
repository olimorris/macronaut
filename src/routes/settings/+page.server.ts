import { fail, redirect } from '@sveltejs/kit';
import { endAllSessions, endSession } from '#lib/server/auth/sessions.ts';
import { getDb } from '#lib/server/db/index.ts';
import { goalForDay, setGoal, type Targets } from '#lib/server/goals/goals.ts';
import { mainNumber, setMainNumber } from '#lib/server/goals/preferences.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { parseNumber } from '#lib/ui/format.ts';
import { TIME_ZONE_COOKIE } from '#lib/ui/time-zone.ts';
import { hasTwoFactor } from '#lib/server/two-factor/store.ts';
import { setWeightUnit, weightUnit } from '#lib/server/weight/unit.ts';
import { WEIGHT_UNITS } from '#lib/ui/weight.ts';
import type { Actions, PageServerLoad } from './$types';

// `locals.user` is set on every page that isn't public. See `src/hooks.server.ts`.

export const load: PageServerLoad = ({ locals, cookies }) => {
	const db = getDb();
	const { id, username, role } = locals.user!;
	const { today, timeZone } = todayFor(db, id, cookies.get(TIME_ZONE_COOKIE));
	const goal = goalForDay(db, id, today);

	return {
		account: String(id),
		username,
		isAdmin: role === 'admin',
		twoFactor: hasTwoFactor(db, id),
		today,
		timeZone,
		mainNumber: mainNumber(db, id),
		weightUnit: weightUnit(db, id),
		targets: {
			calories: goal?.calories ?? null,
			protein: goal?.protein ?? null,
			carbs: goal?.carbs ?? null,
			fat: goal?.fat ?? null
		}
	};
};

export const actions: Actions = {
	async mainNumber({ request, locals }) {
		const value = (await request.formData()).get('mainNumber');
		if (value !== 'left' && value !== 'eaten') return fail(400);
		setMainNumber(getDb(), locals.user!.id, value);
	},

	async weightUnit({ request, locals }) {
		const value = (await request.formData()).get('weightUnit');
		const unit = WEIGHT_UNITS.find((unit) => unit === value);
		if (!unit) return fail(400);
		setWeightUnit(getDb(), locals.user!.id, unit);
	},

	async targets({ request, locals, cookies }) {
		const form = await request.formData();
		const targets: Targets = { calories: null, protein: null, carbs: null, fat: null };
		const problems: Partial<Record<keyof Targets, string>> = {};
		for (const name of Object.keys(targets) as (keyof Targets)[]) {
			const value = parseNumber(String(form.get(name) ?? ''));
			if (Number.isNaN(value)) problems[name] = 'Enter a number, or leave it empty.';
			else targets[name] = value;
		}
		if (Object.keys(problems).length > 0) return fail(400, { problems });

		const db = getDb();
		const { id } = locals.user!;
		setGoal(db, id, todayFor(db, id, cookies.get(TIME_ZONE_COOKIE)).today, targets);
		return { saved: true };
	},

	signOut({ cookies }) {
		endSession(getDb(), cookies);
		redirect(303, '/sign-in');
	},
	signOutEverywhere({ cookies, locals }) {
		endAllSessions(getDb(), locals.user!.id);
		endSession(getDb(), cookies);
		redirect(303, '/sign-in');
	}
};
