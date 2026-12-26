import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { removePerson } from '#lib/server/auth/people.ts';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import {
	cofidFoods,
	createdFoods,
	createdServings,
	offFixes,
	offFoods,
	users
} from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { readFood } from '#lib/server/foods/form.ts';
import { searchFoods } from '#lib/server/foods/search.ts';
import { entriesForDay } from '#lib/server/log/entries.ts';
import AmountPanel from '#lib/ui/AmountPanel.svelte';
import { actions as addActions, load as addLoad } from '../add/+page.server.ts';
import { actions, load } from './[source]/[id]/+page.server.ts';
import { load as listLoad } from './+page.server.ts';
import Page from './+page.svelte';
import { actions as newActions } from './new/+page.server.ts';

let db: Db;
let ann: number;
let ben: number;
let bar: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const TODAY = '2026-12-26';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	ben = addUser(db);
	bar = db
		.insert(offFoods)
		.values({ barcode: '1', name: 'Oat bar', per: 'g', calories: 450, sugar: 20, salt: 1.234 })
		.returning()
		.get().id;
});

afterEach(() => {
	db.$client.close();
});

type Fields = Record<string, string> | [string, string][];

function event(userId: number, path: string, params = {}, form?: Fields, role = 'member') {
	const made = new Device().event(path);
	made.locals.user = { id: userId, username: 'Ann', role: role as 'member' };
	Object.assign(made, { params });
	if (form) {
		const body = new URLSearchParams(form);
		Object.assign(made, { request: new Request(made.url, { method: 'POST', body }) });
	}
	return made as never;
}

/** What a redirect or refusal throws, or else what came back. */
async function answer(run: () => unknown) {
	try {
		return await run();
	} catch (thrown) {
		return thrown;
	}
}

const create = async (fields: Fields, userId = ann) => {
	await answer(() => newActions.default(event(userId, '/foods/new', {}, fields)));
	return db.select().from(createdFoods).all().at(-1)!.id;
};

type Source = 'created' | 'off' | 'cofid';

const send = (
	action: keyof typeof actions,
	source: Source,
	id: number,
	fields: Fields = {},
	userId = ann,
	{ query = '', role = 'member' } = {}
) =>
	answer(() =>
		actions[action](
			event(
				userId,
				`/foods/${source}/${id}?/${action}${query}`,
				{ source, id: String(id) },
				fields,
				role
			)
		)
	);

const open = (source: Source, id: number, userId = ann) =>
	answer(() =>
		load(event(userId, `/foods/${source}/${id}`, { source, id: String(id) }))
	) as Promise<never>;

/** A food as the person finds it. */
const found = (name: string, userId = ann) => searchFoods(db, userId, name)[0];

const list = async (userId = ann) =>
	(await listLoad(event(userId, '/foods'))) as Awaited<ReturnType<typeof listLoad>> & object;

/** What the fix form sends when nothing has been typed: the food's values as it shows them. */
const asShown = { name: 'Oat bar', per: 'g', calories: '450', sugar: '20', salt: '1.23' };

/** Adds the food from Add food, and returns that day's entries. */
async function log(source: Source, foodId: number, userId = ann) {
	const form = {
		id: crypto.randomUUID(),
		day: TODAY,
		meal: 'lunch',
		source,
		foodId: String(foodId),
		amount: '40'
	};
	return answer(() => addActions.add(event(userId, '/add', {}, form)));
}

const entries = () => entriesForDay(db, ann, TODAY);

const sourdough: Fields = {
	name: 'Sourdough',
	per: 'g',
	calories: '250',
	protein: '0',
	fat: '',
	'portion-name': '1 slice',
	'portion-amount': '40',
	barcode: '50 1234'
};

describe('a created food', () => {
	test('saves blank as unknown and zero as zero, and everyone can find and log it', async () => {
		const id = await create(sourdough);

		expect(found('sourdough', ben)).toMatchObject({
			calories: 250,
			protein: 0,
			fat: null,
			mine: false,
			portions: [{ name: '1 slice', multiplier: 0.4 }]
		});
		expect(db.select().from(createdFoods).get()).toMatchObject({ barcode: '501234' });
		expect(await log('created', id, ben)).toBeUndefined();
	});

	test('can be edited by its creator, portions and all', async () => {
		const id = await create(sourdough);

		await send('save', 'created', id, {
			name: 'Rye',
			per: 'ml',
			calories: '',
			fibre: '5',
			'portion-name': '2 slices',
			'portion-amount': '80'
		});

		expect(found('rye', ben)).toMatchObject({
			per: 'ml',
			calories: null,
			fibre: 5,
			portions: [{ name: '2 slices', multiplier: 0.8 }]
		});
		expect(db.select().from(createdServings).all()).toHaveLength(1);
	});

	test.each(['save', 'delete'] as const)(
		'nobody else can %s it, not even the admin',
		async (action) => {
			const id = await create(sourdough, ben);
			db.update(users).set({ role: 'admin' }).run();
			const before = found('sourdough');

			const refused = await send(action, 'created', id, { name: 'Mine', per: 'g' }, ann, {
				role: 'admin'
			});

			expect(refused).toMatchObject({ status: 403 });
			expect(await open('created', id)).toMatchObject({ status: 403 });
			expect(found('sourdough')).toEqual(before);
		}
	);

	test.each(['save', 'delete'] as const)(
		'nobody can %s it once its creator is removed',
		async (action) => {
			const id = await create(sourdough, ben);
			removePerson(db, ann, ben);

			const refused = await send(action, 'created', id, { name: 'Mine', per: 'g' });

			expect(refused).toMatchObject({ status: 403 });
			expect(found('sourdough')).toMatchObject({ name: 'Sourdough' });
		}
	);

	test('once deleted, is gone everywhere, and its row, portions and entries stay', async () => {
		const id = await create(sourdough);
		await log('created', id);
		await log('created', id, ben);
		const before = entries();

		await send('delete', 'created', id);

		expect(searchFoods(db, ben, 'sourdough')).toEqual([]);
		for (const userId of [ann, ben]) {
			const data = (await addLoad(event(userId, '/add'))) as {
				often: Record<string, unknown[]>;
			};
			expect(data.often.lunch).toEqual([]);
		}
		expect((await list()).created).toEqual([]);
		expect(await log('created', id, ben)).toMatchObject({ status: 400 });
		expect(await send('save', 'created', id, sourdough)).toMatchObject({ status: 404 });
		expect(db.select().from(createdFoods).all()).toHaveLength(1);
		expect(db.select().from(createdServings).all()).toHaveLength(1);
		expect(entries()).toEqual(before);
		expect(before[0].createdFoodId).toBe(id);
	});

	test('editing it leaves entries as they were', async () => {
		const id = await create(sourdough);
		await log('created', id);
		const before = entries();

		await send('save', 'created', id, { name: 'Rye', per: 'ml', calories: '1' });

		expect(entries()).toEqual(before);
	});
});

describe('fixing an Open Food Facts food', () => {
	const original = () => db.select().from(offFoods).get();

	test('changes it for that person alone, and only what they changed', async () => {
		const food = original();

		await send('save', 'off', bar, { ...asShown, calories: '400', sugar: '' });

		expect(found('oat')).toMatchObject({ calories: 400, sugar: null, salt: 1.234, fixed: true });
		expect(found('oat', ben)).toMatchObject({ calories: 450, sugar: 20, fixed: false });
		expect(original()).toEqual(food);

		// What they didn't change still follows the food.
		db.update(offFoods).set({ name: 'Oaty bar', salt: 2, sugar: 30 }).run();
		expect(found('oaty')).toMatchObject({ calories: 400, sugar: null, salt: 2 });
	});

	test('keeps a fix that is saved again, and drops one that is typed back', async () => {
		await send('save', 'off', bar, { ...asShown, calories: '400', sugar: '' });
		await send('save', 'off', bar, { ...asShown, calories: '400', sugar: '' });
		expect(found('oat')).toMatchObject({ calories: 400, sugar: null });

		await send('save', 'off', bar, asShown);

		expect(found('oat')).toMatchObject({ calories: 450, sugar: 20, fixed: false });
		expect(db.select().from(offFixes).all()).toEqual([]);
	});

	test('clearing a value the food never gave drops the correction', async () => {
		await send('save', 'off', bar, { ...asShown, protein: '9' });
		expect(found('oat')).toMatchObject({ protein: 9, fixed: true });

		await send('save', 'off', bar, { ...asShown, protein: '' });

		expect(found('oat')).toMatchObject({ protein: null, fixed: false });
		db.update(offFoods).set({ protein: 7 }).run();
		expect(found('oat')).toMatchObject({ protein: 7 });
	});

	test('alcohol and caffeine can be fixed, and made unknown', async () => {
		db.update(offFoods).set({ alcohol: 3.945, caffeine: 32 }).run();
		// As shown, the alcohol is rounded.
		const shown = { ...asShown, alcohol: '3.95', caffeine: '32' };
		await send('save', 'off', bar, { ...shown, caffeine: '' });
		expect(found('oat')).toMatchObject({ alcohol: 3.945, caffeine: null });

		await send('save', 'off', bar, { ...shown, alcohol: '4', caffeine: '30' });
		expect(found('oat')).toMatchObject({ alcohol: 4, caffeine: 30 });
		expect(found('oat', ben)).toMatchObject({ alcohol: 3.945, caffeine: 32 });
	});

	test('takes values per serving', async () => {
		// Untouched fields show the food's values for the serving.
		await send('save', 'off', bar, {
			...asShown,
			basis: 'serving',
			serving: '40',
			calories: '120',
			sugar: '8',
			salt: '0.49'
		});

		expect(found('oat')).toMatchObject({ calories: 300, sugar: 20, salt: 1.234 });
	});

	test('going back removes their fix and nobody else’s', async () => {
		await send('save', 'off', bar, { ...asShown, calories: '400' });
		await send('save', 'off', bar, { ...asShown, calories: '410' }, ben);

		await send('reset', 'off', bar);

		expect(found('oat')).toMatchObject({ calories: 450, fixed: false });
		expect(found('oat', ben)).toMatchObject({ calories: 410 });
	});

	test('fixing and going back leave entries as they were', async () => {
		await log('off', bar);
		const before = entries();

		await send('save', 'off', bar, { ...asShown, name: 'Bar', calories: '1' });
		expect(entries()).toEqual(before);
		await send('reset', 'off', bar);
		expect(entries()).toEqual(before);
	});
});

test('a fix never stores the brand in the name, however often it is saved', async () => {
	db.update(offFoods).set({ brand: 'Oaties' }).run();

	for (const calories of ['400', '410']) {
		const { food } = (await open('off', bar)) as { food: { name: string } };
		expect(food.name).toBe('Oat bar');
		await send('save', 'off', bar, { ...asShown, name: food.name, calories });
	}
	expect(db.select().from(offFixes).get()).toMatchObject({ name: null, calories: 410 });

	const { body } = render(Page, { props: { data: (await list()) as never } });
	expect(body).toContain('>Oaties Oat bar<');
	expect(body).toContain('aria-label="Edit Oaties Oat bar"');
});

test.each(['save', 'reset', 'delete'] as const)(
	'a request to %s a CoFID food is refused',
	async (action) => {
		const id = db
			.insert(cofidFoods)
			.values({ code: '1', name: 'Rice', per: 'g', calories: 130 })
			.returning()
			.get().id;
		const before = db.select().from(cofidFoods).all();

		expect(await send(action, 'cofid', id, { name: 'Mine', per: 'g' })).toMatchObject({
			status: 403
		});
		expect(await open('cofid', id)).toMatchObject({ status: 403 });
		expect(db.select().from(cofidFoods).all()).toEqual(before);
	}
);

test('saving goes back to where the person came from', async () => {
	const save = (query: string) => send('save', 'off', bar, asShown, ann, { query });

	expect(await save('')).toMatchObject({ status: 303, location: '/foods' });
	expect(await save(`&meal=lunch&day=${TODAY}`)).toMatchObject({
		location: `/add?meal=lunch&day=${TODAY}&food=off-${bar}`
	});
});

test('the Foods page lists what the person created and fixed, with links to change them', async () => {
	const id = await create(sourdough);
	await create({ name: 'Ben’s soup', per: 'ml' }, ben);
	await send('save', 'off', bar, { ...asShown, calories: '400' });

	const { body } = render(Page, { props: { data: (await list()) as never } });

	expect(body).toContain(`href="/foods/created/${id}"`);
	expect(body).toContain(`href="/foods/off/${bar}"`);
	expect(body).toContain('href="/foods/new"');
	expect(body).not.toContain('soup');
});

test('the amount panel links to changing only a food that can be changed', async () => {
	await create(sourdough);
	db.insert(cofidFoods).values({ code: '1', name: 'Rice', per: 'g' }).run();
	const panel = (name: string, userId = ann) =>
		render(AmountPanel, {
			props: { food: found(name, userId), meal: 'lunch', onadd: async () => {} }
		}).body;

	expect(panel('sourdough')).toContain('Edit this food');
	expect(panel('oat')).toContain('Fix these values');
	expect(panel('sourdough', ben)).not.toContain('<a');
	expect(panel('rice')).not.toContain('<a');

	// Leaving the saved meal editor would lose the meal being made.
	const inEditor = { food: found('oat'), label: 'Add to meal', onadd: async () => {} };
	const { body } = render(AmountPanel, { props: inEditor });
	expect(body).not.toContain('Fix these values');
	// The credit's links are there, and open a new tab.
	const links = body.split('<a ').slice(1);
	expect(links.every((link) => link.split('>')[0].includes('target="_blank"'))).toBe(true);
});

describe('reading the form', () => {
	const read = (fields: Record<string, string> | [string, string][]) => {
		const form = new FormData();
		for (const [name, value] of new URLSearchParams(fields)) form.append(name, value);
		return readFood(form);
	};

	test.each([
		['no name', { per: 'g' }, 'name'],
		['no unit', { name: 'A' }, 'per'],
		['a value that is not a number', { name: 'A', per: 'g', fat: 'lots' }, 'fat'],
		['per serving with no weight', { name: 'A', per: 'g', basis: 'serving' }, 'serving'],
		['a portion with no size', { name: 'A', per: 'g', 'portion-name': 'x' }, 'portion-amount-0'],
		[
			'a portion with no name',
			{ name: 'A', per: 'g', 'portion-amount': '4', 'portion-name': '' },
			'portion-name-0'
		],
		['a barcode with letters', { name: 'A', per: 'g', barcode: 'abc' }, 'barcode']
	])('refuses %s', (_, fields, field) => {
		expect(read(fields as Record<string, string>)).toHaveProperty(`problems.${field}`);
	});

	test('refuses two portions with one name', () => {
		expect(
			read([
				['name', 'A'],
				['per', 'g'],
				['portion-name', 'x'],
				['portion-amount', '1'],
				['portion-name', 'x'],
				['portion-amount', '2']
			])
		).toHaveProperty('problems.portion-name-1');
	});
});
