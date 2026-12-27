import { isHttpError } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device, redirectOf } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { setWeightUnit } from '#lib/server/weight/unit.ts';
import { addReading, addWeight, allWeights, findWeight } from '#lib/server/weight/weights.ts';
import type { PageData } from './$types';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';
import type { PageData as EditData } from './[id]/$types';
import { actions as editActions, load as loadEdit } from './[id]/+page.server.ts';
import EditPage from './[id]/+page.svelte';

let db: Db;
let ann: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	vi.useFakeTimers({ now: new Date('2026-12-26T11:04:00Z') });
});

afterEach(() => {
	vi.useRealTimers();
	db.$client.close();
});

interface Options {
	form?: Record<string, string>;
	id?: string;
	userId?: number;
	zone?: string;
}

function event({ form, id = '', userId = ann, zone = 'Europe/London' }: Options = {}) {
	const device = new Device();
	device.jar.set('time-zone', zone);
	const made = device.event(`/weight/${id}`, form);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	return Object.assign(made, { params: { id } }) as unknown as Parameters<typeof load>[0] &
		Parameters<typeof loadEdit>[0] &
		Parameters<typeof actions.add>[0] &
		Parameters<typeof editActions.save>[0];
}

const open = async (options?: Options) => (await load(event(options))) as PageData;
const show = (data: PageData) => render(Page, { props: { data, form: null } }).body;

/** What a form sends when the given fields are typed over. */
function formFrom(body: string, typed: Record<string, string>) {
	const shown: Record<string, string> = {};
	for (const [input] of body.matchAll(/<input[^>]*>/g)) {
		shown[input.match(/ name="([^"]+)"/)![1]] = input.match(/ value="([^"]*)"/)?.[1] ?? '';
	}
	return { ...shown, ...typed };
}

const addForm = async (typed: Record<string, string>) => formFrom(show(await open()), typed);

async function editForm(id: string, typed: Record<string, string>) {
	const data = (await loadEdit(event({ id }))) as EditData;
	return formFrom(render(EditPage, { props: { data, form: null } }).body, typed);
}

const add = (day: string, time: string, kg: number) =>
	addWeight(db, { userId: ann, kg, day, time, source: 'typed' });

/** The text on the page, without tags or Svelte's markers. */
const text = (html: string) =>
	html
		.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ');

describe('adding', () => {
	test.each([
		['Pacific/Kiritimati', '2026-12-27', '01:04'],
		['Etc/GMT+12', '2026-12-25', '23:04']
	])('the date and time start at now in %s', async (zone, day, time) => {
		const form = formFrom(show(await open({ zone })), {});

		expect(form).toMatchObject({ day, time });
	});

	test('saves the weight, date and time typed, as typed in', async () => {
		const form = await addForm({ weight: '80.5', day: '2026-12-24', time: '07:05' });

		expect(await actions.add(event({ form }))).toEqual({ saved: true });

		expect(allWeights(db, ann)).toMatchObject([
			{ kg: 80.5, day: '2026-12-24', time: '07:05', source: 'typed' }
		]);
	});

	test('stone and pounds are typed as two values', async () => {
		setWeightUnit(db, ann, 'st');

		await actions.add(event({ form: await addForm({ stone: '12', pounds: '7' }) }));

		expect(allWeights(db, ann)[0].kg).toBeCloseTo(79.37866475, 9);
	});

	test('a form opened before the unit changed is read in the unit it showed', async () => {
		const form = await addForm({ weight: '80' });
		setWeightUnit(db, ann, 'lb');

		await actions.add(event({ form }));

		expect(allWeights(db, ann)[0].kg).toBe(80);
	});

	test.each([
		['weight', ''],
		['weight', 'heavy'],
		['weight', '0'],
		['weight', '-80'],
		['day', '2026-02-30'],
		['day', ''],
		['time', '25:00'],
		['time', '']
	])('a %s of "%s" is refused by its field', async (name, value) => {
		const form = await addForm({ weight: '80', [name]: value });

		const result = await actions.add(event({ form }));

		expect(result).toMatchObject({ status: 400 });
		expect(result).toHaveProperty('data.problems', { [name]: expect.any(String) });
		expect(allWeights(db, ann)).toEqual([]);
	});

	test('stone and pounds that are both blank are refused', async () => {
		setWeightUnit(db, ann, 'st');

		const result = await actions.add(event({ form: await addForm({}) }));

		expect(result).toHaveProperty('data.problems', { weight: expect.any(String) });
	});
});

describe('adding from the last weight', () => {
	test.each([
		['kg', 80.123456, 80.1],
		['lb', 80.123456, 176.6 * 0.45359237],
		['st', 80.123456, 176.6 * 0.45359237]
	] as const)('saved untouched in %s, it is a new weight as shown', async (unit, kg, saved) => {
		const old = add('2026-12-20', '07:05', kg);
		setWeightUnit(db, ann, unit);

		await actions.add(event({ form: await addForm({}) }));

		const [added, before] = allWeights(db, ann);
		expect(added).toMatchObject({ day: '2026-12-26', time: '11:04', source: 'typed' });
		expect(added.kg).toBeCloseTo(saved, 9);
		expect(before).toEqual(old);
	});
});

describe('the screen', () => {
	test('says when there are no weights, in place of the chart and history', async () => {
		const body = show(await open());

		expect(text(body)).toContain('No weights yet');
		expect(text(body)).not.toContain('Over time');
		expect(text(body)).not.toContain('History');
		expect(body).toContain('href="/settings/connections"');
	});

	test('lists every weight, and charts the last of each day', async () => {
		add('2025-12-31', '08:00', 82);
		add('2026-12-20', '08:00', 79);
		addReading(db, { id: 'scale', userId: ann, kg: 80, day: '2026-12-26', time: '07:05' });
		add('2026-12-26', '21:30', 81);

		const [chart, history] = text(show(await open())).split(' History ');

		// The table for screen readers.
		expect(chart.split(' Weight by day ')[1].trim()).toBe(
			'Day Weight Sun 20 December 79.0 kg Sat 26 December 81.0 kg'
		);
		expect(history).toMatch(
			/81.0 kg Today at 21:30, typed in +80.0 kg Today at 07:05, from your scale +79.0 kg Sun 20 Dec at 08:00, typed in +82.0 kg Wed 31 Dec 2025 at 08:00, typed in/
		);
	});

	test('one weight still draws a chart', async () => {
		add('2026-12-26', '07:05', 80);

		expect(show(await open())).toContain('d="M50 100h0"');
	});

	test('says when the last month has no weights, and leaves the change out', async () => {
		add('2026-09-01', '07:05', 80);
		add('2026-10-01', '07:05', 81);

		const body = text(show(await open()));

		expect(body).toContain('81.0 kg Thu 1 Oct at 07:05, typed in. ');
		expect(body).toContain('No weights in the last month.');
		expect(body).toContain('3 months');
		expect(body).not.toContain('more than');
	});
});

describe('correcting', () => {
	test('changes the weight, date and time, then goes back to the history', async () => {
		const { id } = add('2026-12-26', '07:05', 80);
		const form = await editForm(id, { weight: '79.5', day: '2026-12-25', time: '08:10' });

		expect(await redirectOf(() => editActions.save(event({ id, form })))).toBe('/weight');

		expect(findWeight(db, ann, id)).toMatchObject({ kg: 79.5, day: '2026-12-25', time: '08:10' });
	});

	test.each(['kg', 'lb', 'st'] as const)(
		'saving in %s without typing a weight keeps the exact one',
		async (unit) => {
			const { id } = add('2026-12-26', '07:05', 80.123456);
			setWeightUnit(db, ann, unit);

			const form = await editForm(id, { time: '08:10' });
			await redirectOf(() => editActions.save(event({ id, form })));

			expect(findWeight(db, ann, id)).toMatchObject({ kg: 80.123456, time: '08:10' });
		}
	);

	test('changing only the pounds keeps the stone', async () => {
		const { id } = add('2026-12-26', '07:05', 80);
		setWeightUnit(db, ann, 'st');

		const form = await editForm(id, { pounds: '7' });
		await redirectOf(() => editActions.save(event({ id, form })));

		expect(findWeight(db, ann, id)?.kg).toBeCloseTo(79.37866475, 9);
	});

	test('clearing the weight is refused', async () => {
		const { id } = add('2026-12-26', '07:05', 80);

		const result = await editActions.save(event({ id, form: await editForm(id, { weight: '' }) }));

		expect(result).toHaveProperty('data.problems', { weight: expect.any(String) });
		expect(findWeight(db, ann, id)?.kg).toBe(80);
	});

	test('a mistake made in the panel comes back to that weight', async () => {
		const { id } = add('2026-12-26', '07:05', 80);
		const form = await editForm(id, { weight: 'heavy' });

		const result = await actions.save(event({ form }));

		expect(result).toMatchObject({
			status: 400,
			data: { on: id, problems: { weight: expect.any(String) } }
		});
		expect(findWeight(db, ann, id)?.kg).toBe(80);
	});

	test('from the panel, an untouched weight stays exact and from the scale', async () => {
		const reading = { id: 'scale', userId: ann, kg: 80.123456, day: '2026-12-26', time: '07:05' };
		addReading(db, reading);

		await actions.save(event({ form: await editForm('scale', { day: '2026-12-25' }) }));

		expect(allWeights(db, ann)).toMatchObject([
			{ ...reading, day: '2026-12-25', source: 'device' }
		]);
	});

	test('deletes only the one asked for', async () => {
		const { id } = add('2026-12-26', '07:05', 80);
		const other = add('2026-12-25', '07:05', 81);

		await actions.remove(event({ form: { id } }));

		expect(allWeights(db, ann)).toEqual([other]);
	});

	test("someone else's weight isn't found", async () => {
		const weight = add('2026-12-26', '07:05', 80);
		const form = await editForm(weight.id, { weight: '1' });
		const theirs = { id: weight.id, userId: addUser(db) };

		for (const attempt of [
			() => loadEdit(event(theirs)),
			() => editActions.save(event({ ...theirs, form })),
			() => actions.save(event({ ...theirs, form })),
			() => actions.remove(event({ ...theirs, form: { id: weight.id } }))
		]) {
			const thrown = await (async () => attempt())().catch((error: unknown) => error);
			expect(isHttpError(thrown, 404)).toBe(true);
		}
		expect((await open({ userId: theirs.userId })).weights).toEqual([]);
		expect(allWeights(db, ann)).toEqual([weight]);
	});
});

describe('undoing a delete', () => {
	async function remove(id: string) {
		const result = await actions.remove(event({ form: { id } }));
		return (result as { deleted: { undo: string } }).deleted.undo;
	}

	test('puts back the same weight, and a repeat from the scale is still recognised', async () => {
		const reading = { id: 'scale', userId: ann, kg: 80.123456, day: '2026-12-24', time: '07:30' };
		addReading(db, reading);
		// At the same minute, so only when they were added says which is the latest.
		vi.advanceTimersByTime(1000);
		add('2026-12-24', '07:30', 81);
		const before = allWeights(db, ann);

		const undo = await remove('scale');
		expect(allWeights(db, ann)).toHaveLength(1);
		// Pressed twice.
		await actions.restore(event({ form: { undo } }));
		await actions.restore(event({ form: { undo } }));
		addReading(db, reading);

		expect(allWeights(db, ann)).toEqual(before);
		expect(before[1]).toMatchObject({ ...reading, source: 'device' });
	});

	test('nobody else can use it, or make one up', async () => {
		const { id } = add('2026-12-24', '07:30', 80);
		const undo = await remove(id);
		const [body, signature] = undo.split('.');
		const weight = JSON.parse(Buffer.from(body, 'base64url').toString());
		const changed = Buffer.from(JSON.stringify({ ...weight, kg: 1 })).toString('base64url');

		for (const attempt of [
			{ userId: addUser(db), form: { undo } },
			{ form: { undo: `${changed}.${signature}` } },
			{ form: { undo: body } },
			{ form: { undo: '' } }
		]) {
			expect(await actions.restore(event(attempt))).toMatchObject({ status: 400 });
		}
		expect(allWeights(db, ann)).toEqual([]);
	});
});
