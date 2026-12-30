import { isHttpError, isRedirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import {
	cofidFoods,
	createdFoods,
	offFoods,
	recipeIngredients,
	recipes,
	usdaFoods,
	users
} from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { deleteFood, myFoods, resetFix, saveFix, updateFood } from '#lib/server/foods/manage.ts';
import { foodFinder, searchFoods } from '#lib/server/foods/search.ts';
import { entriesForDay } from '#lib/server/log/entries.ts';
import { listMeals, saveMeal } from '#lib/server/meals/index.ts';
import { findRecipe, listRecipes, type OwnRecipe } from '#lib/server/recipes/index.ts';
import { actions as addActions, load as loadAdd } from '../add/+page.server.ts';
import { actions as recipeActions, load as loadRecipe } from './[id]/+page.server.ts';
import RecipeEditor from './RecipeEditor.svelte';
import RecipePage from './[id]/+page.svelte';
import { actions as editActions, load as loadEdit } from './[id]/edit/+page.server.ts';
import { actions as newActions } from './new/+page.server.ts';
import NewRecipePage from './new/+page.svelte';
import AmountPanel from '#lib/ui/AmountPanel.svelte';

let db: Db;
let ann: number;
let ben: number;
let beans: number;
let mince: number;
let stock: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const TODAY = '2026-12-26';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	ben = addUser(db);
	vi.useFakeTimers({ now: new Date('2026-12-26T18:00:00Z') });
	beans = db
		.insert(cofidFoods)
		.values({ code: '1', name: 'Kidney beans', per: 'g', calories: 100, protein: 8, fat: 1 })
		.returning()
		.get().id;
	mince = db
		.insert(offFoods)
		.values({ barcode: '1', name: 'Beef mince', per: 'g', calories: 200, protein: 20, fat: 12 })
		.returning()
		.get().id;
	// Its fat is unknown.
	stock = db
		.insert(createdFoods)
		.values({ name: 'Stock', per: 'ml', calories: 10, protein: 0, createdBy: ann })
		.returning()
		.get().id;
});

afterEach(() => {
	vi.useRealTimers();
	db.$client.close();
});

type Form = [string, string][];

function event(userId: number, path: string, params = {}, form?: Form) {
	const made = new Device().event(path);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	Object.assign(made, { params });
	if (form) {
		const body = new URLSearchParams(form);
		Object.assign(made, { request: new Request(made.url, { method: 'POST', body }) });
	}
	return made as never;
}

/** What an action or load returned or threw: a redirect's location, or an error's status. */
async function answer(run: () => unknown) {
	try {
		return await run();
	} catch (error) {
		if (isRedirect(error)) return error.location;
		if (isHttpError(error)) return error.status;
		throw error;
	}
}

type Source = 'cofid' | 'usda' | 'off' | 'created' | 'recipe';

const part = (source: Source, foodId: number, amount: number) => ({ source, foodId, amount });

/** 400 g of beans and 500 g of mince: 1400 kcal, 132 g protein. */
const chilliParts = () => [part('cofid', beans, 400), part('off', mince, 500)];

function recipeForm(values: Record<string, string> = {}, ingredients = chilliParts()): Form {
	return Object.entries({
		name: 'Chilli',
		portions: '4',
		cookedWeight: '',
		ingredients: JSON.stringify(ingredients),
		...values
	});
}

const create = (values?: Record<string, string>, ingredients?: ReturnType<typeof part>[]) =>
	answer(() => newActions.default(event(ann, '/recipes/new', {}, recipeForm(values, ingredients))));

/** Creates one as Ann, and returns its ID. */
async function chilli(values?: Record<string, string>, ingredients?: ReturnType<typeof part>[]) {
	await create(values, ingredients);
	return db.select().from(recipes).all().at(-1)!.id;
}

const edit = (id: number, userId: number, form: Form) =>
	answer(() => editActions.default(event(userId, `/recipes/${id}/edit`, { id: `${id}` }, form)));

const remove = (id: number, userId: number) =>
	answer(() => recipeActions.delete(event(userId, `/recipes/${id}`, { id: `${id}` }, [])));

test('a cooked weight in ounces is saved unrounded, and left exactly if it is not typed over', async () => {
	const ounces = { unit: 'oz', 'shown-cookedWeight': '' };
	const id = await chilli({ ...ounces, cookedWeight: '4' });
	expect(findRecipe(db, ann, id)!.cookedWeight).toBe(113.3980925);

	await edit(id, ann, recipeForm({ cookedWeight: '700' }));
	const shown = { unit: 'oz', 'shown-cookedWeight': '24.69' };
	await edit(id, ann, recipeForm({ ...shown, cookedWeight: '24.69' }));
	expect(findRecipe(db, ann, id)!.cookedWeight).toBe(700);

	await edit(id, ann, recipeForm({ ...shown, cookedWeight: '' }));
	expect(findRecipe(db, ann, id)!.cookedWeight).toBeNull();
});

const found = (userId = ann) => searchFoods(db, userId, 'chilli')[0];

/** Logs grams of a recipe from Add food. */
async function log(id: number, amount: number, userId = ann) {
	vi.advanceTimersByTime(1000);
	return addActions.add(
		event(userId, '/add', {}, [
			['id', crypto.randomUUID()],
			['day', TODAY],
			['meal', 'dinner'],
			['source', 'recipe'],
			['foodId', `${id}`],
			['amount', `${amount}`]
		])
	);
}

const logged = (userId = ann) => entriesForDay(db, userId, TODAY);

const fix = (userId: number, calories: number) =>
	saveFix(db, userId, mince, {
		...foodFinder(db, userId)('off', mince)!,
		calories
	});

describe('creating', () => {
	test('saves it and shows its page', async () => {
		expect(await create({ cookedWeight: '1,200' })).toMatch(/^\/recipes\/\d+$/);
		expect(listRecipes(db, ben)).toMatchObject([
			{ name: 'Chilli', portions: 4, cookedWeight: 1200, mine: false }
		]);
	});

	test.each([
		['no name', { name: ' ' }, undefined, /name/],
		['no ingredients', {}, [], /ingredient/],
		['an amount of zero', {}, [part('cofid', 1, 0)], /amount above 0/],
		['no portions', { portions: '' }, undefined, /portions/],
		['zero portions', { portions: '0' }, undefined, /portions/],
		['a cooked weight of zero', { cookedWeight: '0' }, undefined, /cooked weight/],
		['a cooked weight that is not a number', { cookedWeight: 'heavy' }, undefined, /cooked/],
		['a food that does not exist', {}, [part('cofid', 999, 100)], /doesn't exist/]
	])('%s is refused, saying why', async (_, values, ingredients, why) => {
		const result = await create(values, ingredients);

		expect(result).toMatchObject({ status: 400, data: { message: expect.stringMatching(why) } });
		expect(db.select().from(recipes).all()).toEqual([]);
	});

	test('a recipe sent as an ingredient is refused', async () => {
		const id = await chilli();

		const result = await create({ name: 'Double' }, [part('recipe', id, 100)]);

		expect(result).toMatchObject({
			status: 400,
			data: { message: expect.stringContaining('another recipe') }
		});
		expect(db.select().from(recipes).all()).toHaveLength(1);
	});

	test('the ingredient search leaves recipes out', async () => {
		await chilli({ name: 'Bean chilli' });
		const search = async (form: Form) => {
			const result = await addActions.search(event(ann, '/add', {}, form));
			return (result as { foods: { name: string }[] }).foods.map((food) => food.name);
		};

		expect(await search([['q', 'bean']])).toEqual(['Bean chilli', 'Kidney beans']);
		expect(
			await search([
				['q', 'bean'],
				['ingredients', 'yes']
			])
		).toEqual(['Kidney beans']);
	});
});

test('an ingredient with a brand has it on the page and in the editor', async () => {
	const id = await chilli();
	db.update(offFoods).set({ brand: 'Butchers' }).run();
	const recipe = findRecipe(db, ann, id) as OwnRecipe;

	const page = render(RecipePage, { props: { data: { recipe } as never } }).body;
	const editor = render(RecipeEditor, { props: { title: 'Edit', recipe, back: '/' } }).body;

	expect(page).toContain('>Butchers Beef mince<');
	expect(editor).toContain('>Butchers Beef mince<');
	expect(editor).toContain('aria-label="Remove Butchers Beef mince"');
});

test('the page credits Open Food Facts once, under the ingredients, only if one is from it', async () => {
	const pageFor = async (id: number, userId: number) => {
		const data = (await loadRecipe(event(userId, '/', { id: `${id}` }))) as never;
		return render(RecipePage, { props: { data } }).body;
	};
	// Two from Open Food Facts, still one credit.
	const from = await chilli({}, [...chilliParts(), part('off', mince, 100)]);
	const without = await chilli({}, [part('cofid', beans, 400), part('created', stock, 200)]);

	for (const userId of [ann, ben]) {
		const body = await pageFor(from, userId);
		expect(body.split('Contains information from')).toHaveLength(2);
		expect(body).toContain('href="https://world.openfoodfacts.org"');
		const at = body.indexOf('Contains information from');
		expect(at).toBeGreaterThan(body.indexOf('Beef mince'));
		expect(at).toBeLessThan(body.indexOf('id="nutrition"'));

		expect(await pageFor(without, userId)).not.toContain('Contains information from');
	}
});

describe('nutrition', () => {
	test('per portion and per 100 g use the ingredients when there is no cooked weight', async () => {
		const id = await chilli();

		const recipe = findRecipe(db, ann, id)!;

		expect(recipe).toMatchObject({ weight: 900, portionWeight: 225 });
		expect(recipe.per100.calories).toBeCloseTo(1400 / 9);
		expect(found().portions).toEqual([{ name: '1 portion', multiplier: 2.25 }]);
	});

	test('and the cooked weight when there is one', async () => {
		const id = await chilli({ cookedWeight: '700' });

		expect(findRecipe(db, ann, id)).toMatchObject({ weight: 700, portionWeight: 175 });
		expect(found().calories).toBeCloseTo(200);

		await log(id, 175);
		expect(logged()[0].calories).toBeCloseTo(350);
		expect(logged()).toMatchObject([{ name: 'Chilli', amount: 175, amountUnit: 'g' }]);
	});

	test('an unknown value is incomplete on the page, and unknown in search and the log', async () => {
		const id = await chilli({}, [...chilliParts(), part('created', stock, 100)]);

		const data = (await loadRecipe(event(ann, `/recipes/${id}`, { id: `${id}` }))) as never;
		const { body } = render(RecipePage, { props: { data } });
		const text = body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ');

		// The known fat: 4 g from the beans and 60 g from the mince, over 4 portions.
		expect(text).toContain('Fat 16 g incomplete');
		// Nothing gives fibre, so there's no sum to show.
		expect(text).toContain('Fibre Unknown');
		expect(found()).toMatchObject({ fat: null, fibre: null });
		await log(id, 250);
		expect(logged()).toMatchObject([{ fat: null, fibre: null }]);
		expect(logged()[0].protein).toBeCloseTo(33);
	});
});

describe('alcohol and caffeine', () => {
	const NOTE =
		"Alcohol and caffeine count only the ingredients that list them. If any don't, they're logged as unknown.";
	const MISSING = "Some ingredients don't give every value.";
	const full = { calories: 80, protein: 0, carbs: 3, fat: 0 };
	const others = { saturatedFat: 0, sugar: 0, fibre: 0, salt: 0 };
	const make = (name: string, values: object) =>
		db
			.insert(createdFoods)
			.values({ name, per: 'ml', ...full, ...others, createdBy: ann, ...values })
			.returning()
			.get().id;

	async function pageOf(id: number) {
		const data = (await loadRecipe(event(ann, `/recipes/${id}`, { id: `${id}` }))) as never;
		return render(RecipePage, { props: { data } })
			.body.replace(/<!--.*?-->|<[^>]*>/g, ' ')
			.replace(/\s+/g, ' ');
	}

	test('with a gap, the page shows the known part and says so once, and it logs as unknown', async () => {
		const wine = make('Wine', { alcohol: 10, caffeine: 0 });
		const juice = make('Juice', {});
		const id = await chilli({ portions: '2' }, [
			part('created', wine, 200),
			part('created', juice, 200)
		]);

		const page = await pageOf(id);

		expect(page).toContain('Alcohol 10 g 5 g 20 g Caffeine 0 mg');
		expect(page).not.toContain('incomplete');
		expect(page).not.toContain(MISSING);
		expect(page.split(NOTE)).toHaveLength(2);
		await log(id, 200);
		expect(logged()).toMatchObject([{ calories: 160, alcohol: null, caffeine: null }]);
	});

	test('with none, both are carried into the log and there is nothing to say', async () => {
		const id = await chilli({}, [
			part('created', make('Wine', { alcohol: 10, caffeine: 0 }), 200),
			part('created', make('Coffee', { alcohol: 0, caffeine: 40 }), 200)
		]);

		const page = await pageOf(id);

		expect(page).not.toContain(NOTE);
		await log(id, 200);
		expect(logged()).toMatchObject([{ alcohol: 10, caffeine: 40 }]);
	});
});

describe('sharing', () => {
	test('anyone can find and log it, and only its creator can change it', async () => {
		const id = await chilli();

		await log(id, 225, ben);
		expect(logged(ben)).toMatchObject([{ name: 'Chilli', recipeId: id }]);
		expect(found(ben)).toMatchObject({ source: 'recipe', mine: false });
		expect(found(ann)).toMatchObject({ mine: true });

		expect(await answer(() => loadEdit(event(ben, '/', { id: `${id}` })))).toBe(403);
		expect(await edit(id, ben, recipeForm({ name: 'Mine now' }))).toBe(403);
		expect(await remove(id, ben)).toBe(403);
		expect(found(ben).name).toBe('Chilli');

		expect(await edit(id, ann, recipeForm({ name: 'Chilli two' }))).toBe(`/recipes/${id}`);
		expect(found(ben).name).toBe('Chilli two');
	});

	test("everyone sees the creator's numbers, whatever their own fixes", async () => {
		fix(ann, 300);
		fix(ben, 1000);
		const id = await chilli();

		// 400 from the beans and 1500 from Ann's mince.
		for (const userId of [ann, ben]) {
			expect(findRecipe(db, userId, id)!.totals.calories.value).toBe(1900);
			expect(found(userId).calories).toBeCloseTo(1900 / 9);
		}
		await log(id, 900, ben);
		expect(logged(ben)[0].calories).toBeCloseTo(1900);
	});

	test("the creator's fix to a name isn't shown to anyone else", async () => {
		saveFix(db, ann, mince, { ...foodFinder(db, ann)('off', mince)!, name: "Ann's mince" });
		const id = await chilli();

		const names = (userId: number) =>
			findRecipe(db, userId, id)!.ingredients.map(({ food }) => food!.name);
		expect(names(ann)).toEqual(['Kidney beans', "Ann's mince"]);
		expect(names(ben)).toEqual(['Kidney beans', 'Beef mince']);
	});

	describe('with an ingredient its creator has fixed', () => {
		let id: number;

		beforeEach(async () => {
			db.update(offFoods).set({ brand: 'Butchers' }).run();
			saveFix(db, ann, mince, {
				...foodFinder(db, ann)('off', mince)!,
				name: "Ann's mince",
				calories: 300,
				protein: 33
			});
			id = await chilli();
		});

		/** The ingredients from the recipe's page, then from the list. */
		const both = (userId: number) => [
			findRecipe(db, userId, id)!.ingredients,
			listRecipes(db, userId)[0].ingredients
		];

		test('anyone else is sent only what the page shows about each one', () => {
			for (const ingredients of both(ben)) {
				expect(ingredients).toStrictEqual([
					{
						amount: 400,
						food: { name: 'Kidney beans', brand: null, per: 'g', calories: 100, source: 'cofid' }
					},
					{
						amount: 500,
						food: { name: 'Beef mince', brand: 'Butchers', per: 'g', calories: 300, source: 'off' }
					}
				]);
			}

			db.delete(offFoods).run();

			for (const ingredients of both(ben)) {
				expect(ingredients[1]).toStrictEqual({ amount: 500, food: null });
			}
		});

		test('its creator gets the whole food, and can save it from the editor', async () => {
			const whole = foodFinder(db, ann)('off', mince)!;
			expect(whole).toMatchObject({ name: "Ann's mince", protein: 33, fixed: true });
			for (const ingredients of both(ann)) {
				expect(ingredients[1]).toStrictEqual({ amount: 500, food: whole });
			}

			const { recipe } = (await loadEdit(event(ann, '/', { id: `${id}` }))) as {
				recipe: OwnRecipe;
			};
			const { body } = render(RecipeEditor, { props: { title: 'Edit', recipe, back: '/' } });
			const field = body.match(/<input[^>]*name="ingredients"[^>]*>/)![0];
			const sent = JSON.parse(field.match(/value="([^"]*)"/)![1].replaceAll('&quot;', '"'));

			expect(sent).toEqual(chilliParts());
			expect(await edit(id, ann, recipeForm({}, sent))).toBe(`/recipes/${id}`);
		});

		test("anyone else's page shows its calories as the creator sees them", async () => {
			const data = (await loadRecipe(event(ben, '/', { id: `${id}` }))) as never;
			const { body } = render(RecipePage, { props: { data } });
			const text = body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ');

			expect(text).toMatch(/Butchers Beef mince 500 g, 1,?500 kcal/);
		});
	});

	test('a deleted recipe is hidden, and saved meals with it still log', async () => {
		const id = await chilli();
		await log(id, 225, ben);
		saveMeal(db, ben, {
			name: 'Usual',
			items: [{ kind: 'food', source: 'recipe', foodId: id, amount: 225 }]
		});

		expect(await remove(id, ann)).toBe('/foods?show=recipes');

		expect(found()).toBeUndefined();
		expect(listRecipes(db, ann)).toEqual([]);
		expect(await answer(() => loadRecipe(event(ann, '/', { id: `${id}` })))).toBe(404);
		expect(await log(id, 100)).toMatchObject({ status: 400 });
		expect(logged(ben)).toMatchObject([{ name: 'Chilli', recipeId: id }]);

		const [meal] = listMeals(db, ben);
		await addActions.saved(
			event(ben, '/add', {}, [
				['day', TODAY],
				['meal', 'lunch'],
				['saved', `${meal.id}`],
				['from', `${meal.items[0].id}`],
				['id', crypto.randomUUID()]
			])
		);
		expect(logged(ben)).toHaveLength(2);
		expect(logged(ben)[1].calories).toBeCloseTo(350);
	});

	test('keeps its numbers when a created food in it is deleted, and can still be edited', async () => {
		const parts = [part('created', stock, 200)];
		const id = await chilli({}, parts);
		const before = findRecipe(db, ben, id)!.totals;

		deleteFood(db, ann, stock);

		expect(findRecipe(db, ben, id)!.totals).toEqual(before);
		expect(found().calories).toBe(10);
		expect(await edit(id, ann, recipeForm({ name: 'Broth' }, parts))).toBe(`/recipes/${id}`);
		// It can't be added to a new one.
		expect(await create({}, parts)).toMatchObject({ status: 400 });
	});

	test("stays when its creator is removed, with the foods' shared values", async () => {
		fix(ann, 300);
		const id = await chilli();

		db.delete(users).where(eq(users.id, ann)).run();

		expect(findRecipe(db, ben, id)).toMatchObject({
			mine: false,
			totals: { calories: { value: 1400 } }
		});
		expect(findRecipe(db, ben, id)!.ingredients[1].food).toStrictEqual({
			name: 'Beef mince',
			brand: null,
			per: 'g',
			calories: 200,
			source: 'off'
		});
		expect(await edit(id, ben, recipeForm())).toBe(403);
		expect(await remove(id, ben)).toBe(403);
	});

	test('an ingredient whose row is gone makes every total incomplete, not smaller', async () => {
		const id = await chilli();

		db.delete(offFoods).run();

		expect(db.select().from(recipeIngredients).all()).toHaveLength(2);
		expect(findRecipe(db, ann, id)!.totals.calories).toEqual({ value: 400, incomplete: true });
		expect(found().calories).toBeNull();
	});

	test("isn't listed among the foods someone created", async () => {
		await chilli();

		expect(myFoods(db, ann).created.map((food) => food.name)).toEqual(['Stock']);
	});
});

describe('entries already logged stay as they are', () => {
	const changes: [string, (id: number) => unknown][] = [
		[
			'editing the recipe',
			(id) => edit(id, ann, recipeForm({ name: 'New', portions: '2' }, [part('cofid', beans, 1)]))
		],
		['deleting the recipe', (id) => remove(id, ann)],
		[
			'changing an ingredient',
			() =>
				updateFood(db, ann, stock, {
					...foodFinder(db, ann)('created', stock)!,
					barcode: null,
					calories: 999
				})
		],
		['deleting an ingredient', () => deleteFood(db, ann, stock)],
		['fixing an ingredient', () => fix(ann, 999)],
		['resetting a fix', () => resetFix(db, ann, mince)]
	];

	test.each(changes)('after %s', async (_, change) => {
		fix(ann, 300);
		const id = await chilli({}, [...chilliParts(), part('created', stock, 100)]);
		await log(id, 225);
		const before = logged();

		await change(id);

		expect(logged()).toEqual(before);
	});
});

test('closing a recipe or a new one goes to Foods on Recipes', async () => {
	const id = await chilli();
	const data = await loadRecipe(event(ann, `/recipes/${id}`, { id: `${id}` }));
	const props = { data: data as never, form: null };

	for (const { body } of [
		render(RecipePage, { props }),
		render(NewRecipePage, { props: { form: null } as never })
	]) {
		expect(body).toMatch(/<a aria-label="Close" href="\/foods\?show=recipes"/);
	}
});

test('once logged, it shows in "Often at" with the recipe as it is now', async () => {
	const id = await chilli();
	await log(id, 225);
	await edit(id, ann, recipeForm({ cookedWeight: '700' }));

	const data = (await loadAdd(event(ann, '/add?meal=dinner'))) as {
		often: { dinner: { food: { name: string; calories: number }; amount: number }[] };
	};

	expect(data.often.dinner).toMatchObject([{ food: { name: 'Chilli' }, amount: 225 }]);
	expect(data.often.dinner[0].food.calories).toBeCloseTo(200);
});

test.each([
	['from search it starts at 1 portion', undefined, '1', 'portion'],
	['half a portion opens as portions', 112.5, '0.5', 'portions'],
	['an odd weight opens as grams', 100, '100', 'g']
])('%s', async (_, start, value, unit) => {
	await chilli();

	const { body } = render(AmountPanel, {
		props: { food: found(), start, meal: 'dinner', onadd: async () => {} }
	});

	expect(body).toMatch(new RegExp(`<input[^>]*type="text"[^>]*value="${value}"`));
	expect(body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ')).toMatch(
		new RegExp(` ${unit} `)
	);
	expect(body).not.toContain('Edit this food');
});

test('a USDA food is an ingredient in a recipe', async () => {
	const cheese = db
		.insert(usdaFoods)
		.values({ code: 'fndds-1', name: 'Cheese, Swiss', per: 'g', calories: 390 })
		.returning()
		.get().id;

	await chilli({}, [part('usda', cheese, 100)]);

	expect(db.select().from(recipeIngredients).all()).toMatchObject([
		{ usdaFoodId: cheese, cofidFoodId: null, amount: 100 }
	]);
});
