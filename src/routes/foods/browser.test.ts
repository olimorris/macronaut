import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import {
	ann,
	db,
	disconnect,
	kept,
	onServer,
	open,
	page,
	press,
	reopen,
	see,
	site,
	startApp,
	takeSessionOf,
	text,
	today,
	use
} from '#lib/offline/testing.ts';
import { createdFoods, offFixes, offFoods, savedMeals } from '#lib/server/db/schema.ts';
import { createFood, saveFix } from '#lib/server/foods/manage.ts';
import { saveMeal } from '#lib/server/meals/index.ts';
import { UNKNOWN } from '#lib/server/open-food-facts/testing.ts';

/** Foods and the food form in a real browser: the address, the focus, and leaving. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

// The app runs on its own, so Open Food Facts is replaced as it starts. It has nothing.
const NOTHING = `globalThis.fetch = async () => Response.json({ result: { id: 'product_not_found' } })`;
vi.stubEnv('NODE_OPTIONS', `--import data:text/javascript,${encodeURIComponent(NOTHING)}`);
afterAll(() => {
	vi.unstubAllEnvs();
});
startApp();

const SOON = { timeout: 20_000, interval: 50 };
const NO_VALUES = {
	...{ calories: 100, protein: null, carbs: null, fat: null, saturatedFat: null },
	...{ sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null }
};
const food = (name: string) =>
	createFood(db, ann, { name, per: 'g', barcode: null, portions: [], ...NO_VALUES });

beforeEach(async () => {
	db.delete(savedMeals).run();
	db.delete(createdFoods).run();
	page.setDefaultTimeout(15_000);
	await use();
});

const address = () => {
	const { pathname, search } = new URL(page.url());
	return pathname + search;
};
const at = (path: string) => vi.waitFor(() => expect(address()).toBe(path), SOON);
const gone = (words: string) =>
	vi.waitFor(async () => expect(await text()).not.toContain(words), SOON);
const button = (name: string) => press(`::-p-aria([name="${name}"][role="button"])`);
/** A link on a page of its own, and a button where the form is open inside another. */
const goBack = () => press('.food-form [aria-label="Back"]');
const choose = (name: string) => press(`::-p-aria([name="${name}"][role="radio"])`);
const valueOf = (field: string) =>
	page.$eval(`[name="${field}"]`, (input) => (input as HTMLInputElement).value);
const type = async (field: string, words: string) => {
	const box = await page.waitForSelector(`input[name="${field}"]`);
	await box!.type(words);
};
const save = () => press('.foot button[type="submit"]');
const ASKS = 'Leave without saving?';

test('the kind that shows is in the address, and Back and a reload keep it', async () => {
	food('Granola');
	await open('/foods');
	await see('Granola');
	await choose('Saved meals');
	await at('/foods?show=meals');
	await see('Meals you save will show here');
	await gone('Granola');
	await page.reload();
	await see('Meals you save will show here');

	await press('::-p-aria([name="Create a saved meal"])');
	await at('/meals/new');
	await page.goBack();
	await at('/foods?show=meals');
	await see('Meals you save will show here');
});

test('the search box filters the list as someone types, and says when nothing matches', async () => {
	for (const name of ['Crème brûlée', 'Granola']) food(name);
	await open('/foods');
	await see('Granola');

	await page.type('.search input', 'BRULEE cr');
	await gone('Granola');
	expect(await text()).toContain('Crème brûlée');

	await page.type('.search input', 'x');
	await see('Nothing matches "BRULEE crx"');
	expect(await text()).not.toContain('Crème');
	expect(site.requests.join()).not.toContain('?/search');
});

test('the Open Food Facts credit goes when a search finds none of the fixed foods', async () => {
	food('Granola');
	const crisps = { barcode: '5012345678900', name: 'Crisps', per: 'g' } as const;
	const { id } = db.insert(offFoods).values(crisps).returning().get();
	onTestFinished(() => {
		db.delete(offFixes).where(eq(offFixes.foodId, id)).run();
		db.delete(offFoods).where(eq(offFoods.id, id)).run();
	});
	saveFix(db, ann, id, { ...NO_VALUES, name: 'Crisps', per: 'g' });
	await open('/foods');
	await see('Contains information from');

	await page.type('.search input', 'granola');
	await gone('Crisps');
	expect(await text()).toContain('Granola');
	expect(await text()).not.toContain('Contains information from');
});

test('a saved meal made from Foods can be logged once the connection drops', async () => {
	// Foods is the first page opened, so nothing but saving the meal can have kept it.
	await reopen('/foods?show=meals');
	await press('::-p-aria([name="Create a saved meal"])');
	await button('Type in calories');
	await page.waitForSelector('form input[inputmode="decimal"]');
	await page.type('form input[inputmode="decimal"]', '300');
	await press('form button[type="submit"]');
	await type('name', 'Usual breakfast');
	await press('button[form="meal"]');
	await at('/foods?show=meals');
	await see('1 item, 300 kcal');
	await vi.waitFor(async () => {
		expect((await kept()).lists).toMatchObject({ meals: [{ name: 'Usual breakfast' }] });
	}, SOON);

	await disconnect();
	await reopenOffline('/meals?meal=lunch');
	await button('Add Usual breakfast');
	await see('Waiting to send');
	expect(onServer(ann)).toEqual([]);
});

/** `reopen` makes a page with a connection, which the last one didn't have. */
const reopenOffline = (path: string) => reopen(path, (page) => page.setOfflineMode(true));

test('opening the old list online keeps the days saved for later', async () => {
	await page.goto(`${site.origin}/meals`);
	await at('/foods?show=meals');
	await vi.waitFor(async () => {
		const { days, lists } = await kept();
		expect(days?.days).toHaveLength(7);
		expect(lists).toBeDefined();
	}, SOON);
});

test('a refused save lists each mistake, says it beside its box, and keeps what was typed', async () => {
	await open('/foods/new');
	await type('calories', '5l2');
	await type('fat', '0');
	await button('Add a portion');
	await type('portion-name', '1 bar');
	await type('portion-amount', '35');
	await save();

	await see('Not saved yet');
	const said = ['Give it a name', 'Calories must be a number, such as 512'];
	expect(await page.$$eval('.mistakes li', (all) => all.map((one) => one.textContent))).toEqual(
		said
	);
	const beside = await page.$$eval('[aria-invalid]', (all) =>
		all.map((input) => {
			const error = document.getElementById(input.getAttribute('aria-describedby')!)!;
			return [error.textContent, error.querySelectorAll('svg').length];
		})
	);
	expect(beside).toEqual(said.map((words) => [words, 1]));
	expect(await page.evaluate(() => (document.activeElement as HTMLInputElement).name)).toBe('name');
	expect(await valueOf('calories')).toBe('5l2');
	expect(await valueOf('portion-name')).toBe('1 bar');

	await type('name', 'Flapjack');
	await page.$eval('[name="calories"]', (input) => (input as HTMLInputElement).select());
	await type('calories', '412');
	await save();

	// Its amount panel, in Add food.
	await see('412 kcal per 100 g');
	await page.waitForSelector('dialog[open] .stepper input');
	expect(new URL(page.url()).pathname).toBe('/add');
	expect(db.select().from(createdFoods).all()).toMatchObject([
		{ name: 'Flapjack', per: 'g', calories: 412, fat: 0, protein: null, caffeine: null }
	]);
});

test('per serving asks for its size in g or ml, and saves the values per 100', async () => {
	await open('/foods/new');
	expect(await page.$('[name="serving"]')).toBeNull();
	await choose('Per serving');
	await type('name', 'Cola');
	await type('serving', '330');
	await choose('ml');
	await type('calories', '138.6');
	await type('caffeine', '33');
	await save();

	await see('42 kcal per 100 ml');
	const [saved] = db.select().from(createdFoods).all();
	expect(saved).toMatchObject({ per: 'ml', sugar: null });
	expect(saved.calories).toBeCloseTo(42);
	expect(saved.caffeine).toBeCloseTo(10);
});

/** Opens the form in each place it's used, on a food with no name yet where it's a new one. */
const PLACES = {
	'its own page': {
		opened: async () => {
			// Come to from another page, so that there's somewhere to go back to.
			await open('/foods');
			await press('::-p-aria([name="Create a food"])');
			await at('/foods/new');
		},
		back: () => at('/foods')
	},
	'a food to change': {
		opened: async () => {
			db.delete(createdFoods).run();
			const id = food('Soup');
			await open('/foods');
			await press('main li a');
			await at(`/foods/created/${id}`);
		},
		back: () => at('/foods')
	},
	'Add food': {
		opened: async () => {
			await open('/foods');
			await press('.bottom-bar a[href="/add"]');
			await button('Create a food');
		},
		back: () => see('Type in calories')
	},
	Scan: {
		opened: async () => {
			await open('/foods');
			await press('.bottom-bar a[href="/scan"]');
			const box = await page.waitForSelector('.sheet input');
			await box!.type(UNKNOWN);
			await button('Look it up');
			await button('Create a food');
			await page.waitForSelector('[name="barcode"]');
			expect(await valueOf('barcode')).toBe(UNKNOWN);
		},
		back: () => see('Scan a barcode')
	}
};

test.each(Object.entries(PLACES))(
	'leaving %s asks only once something has been typed',
	async (_, { opened, back }) => {
		await opened();
		await page.waitForSelector('.food-form');
		await goBack();
		await back();
		expect(await text()).not.toContain(ASKS);

		await opened();
		const where = address();
		await type('name', 'Stew');
		const typed = await valueOf('name');
		const stay = async () => {
			await see(ASKS);
			await button('Stay here');
			await gone(ASKS);
			// The panel hears that it closed a moment later, and would close again if it was open by then.
			await page.evaluate(
				() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50)))
			);
			expect(address()).toBe(where);
			expect(await valueOf('name')).toBe(typed);
		};

		await goBack();
		await stay();

		await page.evaluate(() => history.back());
		await stay();

		// Closing the tab, where the browser asks. Dismissing it stays.
		const asked = new Promise<string>((done) =>
			page.once('dialog', (dialog) => {
				done(dialog.type());
				void dialog.dismiss();
			})
		);
		await page.close({ runBeforeUnload: true });
		expect(await asked).toBe('beforeunload');
		expect(await valueOf('name')).toBe(typed);

		await goBack();
		await see(ASKS);
		await button('Leave');
		await back();
		expect(await page.$('.food-form')).toBeNull();
	}
);

test.each(['Add food', 'Scan'] as const)(
	'saving a new food from %s opens its amount there',
	async (place) => {
		await PLACES[place].opened();
		const { pathname } = new URL(page.url());
		await type('name', 'Stew');
		await type('calories', '91');
		await save();

		await see('91 kcal per 100 g');
		await page.waitForSelector('.stepper input');
		expect(new URL(page.url()).pathname).toBe(pathname);
		expect(await page.$('.food-form')).toBeNull();
	}
);

test('a link asks too, and leaving goes where it was going', async () => {
	await page.setViewport({ width: 1280, height: 800 });
	await open('/add?meal=lunch');
	await button('Create a food');
	await type('name', 'Stew');

	await press('.sidebar a[href="/weight"]');
	await see(ASKS);
	await button('Stay here');
	await gone(ASKS);
	expect(await valueOf('name')).toBe('Stew');

	// This one is to the page the form is open in.
	await press('.sidebar a[href^="/add"]');
	await see(ASKS);
	await button('Leave');
	await see('Type in calories');
	expect(await page.$('.food-form')).toBeNull();
});

test('the browser goes back once someone says to leave', async () => {
	await PLACES['its own page'].opened();
	await type('name', 'Stew');
	await page.evaluate(() => history.back());
	await see(ASKS);
	await button('Leave');
	await at('/foods');
});

test('undoing what was typed, and saving or resetting, ask nothing', async () => {
	const { id } = db
		.insert(offFoods)
		.values({ barcode: '5053990101597', name: 'Crisps', per: 'g', calories: 533, salt: 1.234 })
		.returning()
		.get();
	await open('/foods');
	await open(`/foods/off/${id}`);
	await page.focus('[name="name"]');
	await page.keyboard.press('End');
	await page.keyboard.type('x');
	await page.keyboard.press('Backspace');
	await choose('Per serving');
	await choose('Per 100 g');
	await goBack();
	await at('/foods');

	await open(`/foods/off/${id}`);
	await page.$eval('[name="calories"]', (input) => (input as HTMLInputElement).select());
	await type('calories', '500');
	await save();
	await at('/foods');
	await see('500 kcal per 100 g');

	await press('main li a');
	await type('protein', '7');
	await button('Go back to the original values');
	await at('/foods');
	await gone('500 kcal');
	expect(await text()).not.toContain(ASKS);
});

/** A saved meal with a linked food and a typed-in item. */
function usual() {
	const item = { kind: 'typed' as const, name: 'Coffee', amount: null, amountUnit: null };
	const saved = saveMeal(db, ann, {
		name: 'Usual breakfast',
		items: [
			{ kind: 'food', source: 'created', foodId: food('Granola'), amount: 40 },
			{ ...item, ...NO_VALUES, calories: 30, isEstimate: false }
		]
	});
	return (saved as { id: number }).id;
}
const mealsKept = () => db.select().from(savedMeals).all();

test.each([
	['Foods', '/foods?show=meals', '2 items, 70 kcal'],
	['Add food', '/add?meal=lunch', 'Granola, Coffee. 70 kcal']
])('a meal deleted from %s goes at once, and Undo puts it back there', async (_, from, listed) => {
	const id = usual();
	const query = from.startsWith('/add') ? `?day=${today}&meal=lunch` : '';
	const back = from.startsWith('/add') ? `/add?day=${today}&meal=lunch` : from;
	await open(`/meals/${id}${query}`);

	await button('Delete meal');
	await at(back);
	await see('Deleted Usual breakfast');
	expect(mealsKept()).toEqual([]);
	// Add food shows its saved meals once they're asked for.
	if (from.startsWith('/add')) await press('::-p-text(Saved meals)');
	await gone(listed);
	// Gone if the page is loaded again.
	await page.evaluate(() => ((window as { same?: boolean }).same = true));

	await press('button.undo');
	await see(listed);
	await gone('Deleted Usual breakfast');
	expect(mealsKept()).toMatchObject([{ id, name: 'Usual breakfast' }]);
	expect(await page.evaluate(() => (window as { same?: boolean }).same)).toBe(true);
});

test('a meal deleted after resting on Close is not in the list', async () => {
	await open(`/meals/${usual()}`);
	// Resting on a link loads where it goes, which is where deleting goes too.
	const loaded = page.waitForResponse(
		(response) => new URL(response.url()).pathname === '/foods/__data.json'
	);
	await page.hover('[aria-label="Close"]');
	await (await loaded).text();

	await button('Delete meal');
	await at('/foods?show=meals');
	await see('Deleted Usual breakfast');

	await gone('2 items, 70 kcal');
});

test('Undo says so when it is refused, and when the server cannot be reached', async () => {
	await open(`/meals/${usual()}`);
	await button('Delete meal');
	await see('Deleted Usual breakfast');

	await site.set('stopped');
	await press('button.undo');
	await see("Couldn't undo. Check your connection, then try again.");
	expect(mealsKept()).toEqual([]);

	await site.set('up');
	// Someone else has signed in from another tab, so the token isn't theirs.
	await takeSessionOf('Bob');
	await page.waitForSelector('button.undo');
	await press('button.undo');
	await see("That can't be undone any more.");
	expect(mealsKept()).toEqual([]);
});

test('a meal that cannot be deleted stays open, and says why', async () => {
	const id = usual();
	await open(`/meals/${id}`);
	await site.set('stopped');

	await button('Delete meal');

	await see("Couldn't delete Usual breakfast. Check your connection, then try again.");
	expect(address()).toBe(`/meals/${id}`);
	expect(mealsKept()).toHaveLength(1);
});

test('without JavaScript, Delete meal still deletes and goes back', async () => {
	const id = usual();
	await page.setJavaScriptEnabled(false);
	await page.goto(`${site.origin}/meals/${id}`);

	await Promise.all([page.waitForNavigation(), button('Delete meal')]);

	expect(address()).toBe('/foods?show=meals');
	expect(mealsKept()).toEqual([]);
});
