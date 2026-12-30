import { fail, redirect } from '@sveltejs/kit';
import { listPeople } from '#lib/server/auth/people.ts';
import { endAllSessions, endSession } from '#lib/server/auth/sessions.ts';
import { getDb, type Db } from '#lib/server/db/index.ts';
import { foodUnit, setFoodUnit } from '#lib/server/food-unit/unit.ts';
import { COUNTRIES, countryFor, setCountry } from '#lib/server/foods/country.ts';
import { goalForDay, setGoal, type Targets } from '#lib/server/goals/goals.ts';
import { mainNumber, setMainNumber } from '#lib/server/goals/preferences.ts';
import { todayFor } from '#lib/server/goals/today.ts';
import { openInvites } from '#lib/server/invites/index.ts';
import { listKeys } from '#lib/server/keys/keys.ts';
import { listWeightCodes } from '#lib/server/keys/weight-codes.ts';
import { listConnections } from '#lib/server/oauth/connections.ts';
import { FOOD_UNITS } from '#lib/ui/food-unit.ts';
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
		twoFactor: hasTwoFactor(db, id),
		/** Only the admin gets this, and the link to People with it. */
		people: role === 'admin' ? describePeople(db) : null,
		connected: describeConnected(db, id),
		today,
		timeZone,
		mainNumber: mainNumber(db, id),
		weightUnit: weightUnit(db, id),
		country: countryFor(db, id),
		foodUnit: foodUnit(db, id),
		targets: {
			calories: goal?.calories ?? null,
			protein: goal?.protein ?? null,
			carbs: goal?.carbs ?? null,
			fat: goal?.fat ?? null
		}
	};
};

/** Such as "3 people, 1 unused invite". */
function describePeople(db: Db) {
	const people = listPeople(db).length;
	const invites = openInvites(db).length;
	return (
		`${people} ${people === 1 ? 'person' : 'people'}, ` +
		`${invites || 'no'} unused ${invites === 1 ? 'invite' : 'invites'}`
	);
}

const inWords = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** Such as "Claude, 2 keys and a scale". */
function describeConnected(db: Db, userId: number) {
	const count = (things: unknown[], one: string) => {
		if (things.length === 0) return [];
		return [things.length === 1 ? `a ${one}` : `${things.length} ${one}s`];
	};
	// An app that's connected twice is named once.
	const apps = new Set(listConnections(db, userId).map(({ appName }) => appName));
	const connected = inWords.format([
		...apps,
		...count(listKeys(db, userId), 'key'),
		...count(listWeightCodes(db, userId), 'scale')
	]);
	return connected ? connected[0].toUpperCase() + connected.slice(1) : 'Nothing is connected';
}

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

	async foodUnit({ request, locals }) {
		const value = (await request.formData()).get('foodUnit');
		const unit = FOOD_UNITS.find((unit) => unit === value);
		if (!unit) return fail(400);
		setFoodUnit(getDb(), locals.user!.id, unit);
	},

	async country({ request, locals }) {
		const value = (await request.formData()).get('country');
		const country = COUNTRIES.find((country) => country === value);
		if (!country) return fail(400);
		setCountry(getDb(), locals.user!.id, country);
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
