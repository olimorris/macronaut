import { eq } from 'drizzle-orm';
import { beforeEach, expect, test, vi } from 'vitest';
import { createdFoods, offFoods, recipes, savedMeals } from '#lib/server/db/schema.ts';
import { addLogEntry } from '#lib/server/log/entries.ts';
import { saveMeal } from '#lib/server/meals/index.ts';
import { saveRecipe } from '#lib/server/recipes/index.ts';
import type { Meal } from '#lib/ui/meals.ts';
import {
	ago,
	ann,
	db,
	eatOften,
	onServer,
	open,
	page,
	press,
	queued,
	reopen,
	see,
	seeNothingLogged,
	site,
	startApp,
	text,
	today,
	use
} from './testing.ts';

/** Add food in a real browser: adding in one tap, and what the amount panel opens on. */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
startApp();

beforeEach(() => {
	db.delete(savedMeals).run();
	db.delete(recipes).run();
});

const SOON = { timeout: 20_000, interval: 50 };
const stored = (entries: object[]) =>
	vi.waitFor(() => {
		expect(onServer(ann)).toHaveLength(entries.length);
		expect(onServer(ann)).toMatchObject(entries);
	}, SOON);
const gone = (words: string) =>
	vi.waitFor(async () => expect(await text()).not.toContain(words), SOON);
/** The hidden "or more" is on its own line in `innerText`. */
const seeTotal = (words: string) =>
	vi.waitFor(async () => expect((await text()).replace(/\s+/g, ' ')).toContain(words), SOON);
const pathname = () => new URL(page.url()).pathname;
const tab = (name: string) => press(`::-p-aria([name="${name}"][role="radio"])`);
const typeQuery = (words: string) => page.type('.search input', words);
const inPanel = (selector: string) => `dialog[open] ${selector}`;
const amount = () =>
	page
		.waitForSelector(inPanel('.stepper input'))
		.then((input) => input!.evaluate((input) => (input as HTMLInputElement).value));

/** Waits until it's gone, because the page hears that it closed a moment later. */
async function closePanel() {
	await press(inPanel('button[aria-label="Close"]'));
	await page.waitForFunction(() => !document.querySelector('dialog .stepper'));
}

/** Presses the row, not its +. */
const openRow = (name: string) => press(`main li button.words ::-p-text(${name})`);

/** Logs a food made by `eatOften` again, after everything before it. */
function eatAgain(createdFoodId: number, name: string, eaten: number, meal: Meal) {
	const entry = { userId: ann, day: ago(1), meal, addedBy: 'person', isEstimate: false } as const;
	const food = { name, createdFoodId, amount: eaten, amountUnit: 'ml' } as const;
	addLogEntry(db, { ...entry, ...food, id: crypto.randomUUID() });
}

const drink = (foodId: number, eaten: number) =>
	({ kind: 'food', source: 'created', foodId, amount: eaten }) as const;

test('+ adds the usual amount and stays, with the day beside it up to date, until Undo', async () => {
	eatOften(ann, 'Flat white');
	eatOften(ann, 'Oat latte');
	await use();
	const session = await page.createCDPSession();
	await page.setViewport({ width: 951, height: 669, isMobile: true, hasTouch: true });
	await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { right: 84 } });
	await open('/add?meal=breakfast');
	const rows = () => page.$$eval('main li .title', (all) => all.map((one) => one.textContent));
	const before = await rows();
	expect(before).toHaveLength(2);
	const beside = () => page.$eval('.split-day', (day) => (day as HTMLElement).innerText);
	const withoutIt = await beside();

	await press('button[aria-label="Add Flat white"]');
	await see('Added Flat white to breakfast');
	await stored([{ name: 'Flat white', amount: 200, meal: 'breakfast' }]);
	await page.waitForSelector('button[aria-label="Added Flat white"]');
	await vi.waitFor(async () => expect(await beside()).not.toBe(withoutIt), SOON);
	expect(pathname()).toBe('/add');
	expect(await rows()).toEqual(before);

	await press('.message .undo');
	await stored([]);
	await page.waitForSelector('button[aria-label="Add Flat white"]');
	await vi.waitFor(async () => expect(await beside()).toBe(withoutIt), SOON);
});

test('+ on a saved meal adds every food in it, and Undo removes them all', async () => {
	const [milk, juice] = [eatOften(ann, 'Oat milk'), eatOften(ann, 'Juice')];
	saveMeal(db, ann, { name: 'Usual', items: [drink(milk, 100), drink(juice, 150)] });
	const values = { calories: null, protein: null, carbs: null, fat: null, saturatedFat: null };
	const others = { sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null };
	const unknown = { name: 'Chutney', amount: null, amountUnit: null, isEstimate: false };
	const chutney = { kind: 'typed' as const, ...unknown, ...values, ...others };
	saveMeal(db, ann, { name: 'With a gap', items: [drink(milk, 100), chutney] });
	await use();
	await open('/add?meal=lunch');
	await tab('Saved meals');
	await see('Oat milk, Juice. 125 kcal');
	await seeTotal('Oat milk, Chutney. 50+ or more kcal');
	await see('+ means');

	await press('button[aria-label="Add Usual"]');
	await see('Added Usual to lunch');
	await stored([
		{ name: 'Oat milk', amount: 100, meal: 'lunch' },
		{ name: 'Juice', amount: 150, meal: 'lunch' }
	]);
	expect(pathname()).toBe('/add');

	await press('.message .undo');
	await stored([]);
});

test('the note about + shows only when a meal has some calories known and some not', async () => {
	const values = { calories: null, protein: null, carbs: null, fat: null, saturatedFat: null };
	const others = { sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null };
	const unknown = { name: 'Chutney', amount: null, amountUnit: null, isEstimate: false };
	const chutney = { kind: 'typed' as const, ...unknown, ...values, ...others };
	saveMeal(db, ann, { name: 'All unknown', items: [chutney] });
	await use();
	await open('/add?meal=lunch');
	await tab('Saved meals');
	await see('All unknown');
	expect(await text()).not.toContain('+ means');

	const milk = eatOften(ann, 'Oat milk');
	saveMeal(db, ann, { name: 'With a gap', items: [drink(milk, 100), chutney] });
	await open('/add?meal=lunch');
	await tab('Saved meals');
	await seeTotal('50+ or more kcal');
	await see('+ means');
});

test('on a folding phone open on its side, a long list of meals with a + scrolls its side, not the page', async () => {
	const values = { calories: null, protein: null, carbs: null, fat: null, saturatedFat: null };
	const others = { sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null };
	const unknown = { name: 'Chutney', amount: null, amountUnit: null, isEstimate: false };
	const chutney = { kind: 'typed' as const, ...unknown, ...values, ...others };
	const milk = eatOften(ann, 'Oat milk');
	for (let count = 1; count <= 25; count++) {
		saveMeal(db, ann, { name: `Meal ${count}`, items: [drink(milk, 100), chutney] });
	}
	await use();
	await page.setViewport({ width: 951, height: 669, isMobile: true, hasTouch: true });
	const cdp = await page.createCDPSession();
	await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { right: 84 } });
	await open('/add?meal=lunch');
	await tab('Saved meals');
	await seeTotal('50+ or more kcal');

	const beyond = (selector: string) =>
		page.$eval(selector, (one) => one.scrollHeight - one.clientHeight);
	expect(await page.evaluate(() => document.documentElement.dataset.layout)).toBe('split');
	expect(await beyond('.split-main')).toBeGreaterThan(0);
	expect(await beyond('html')).toBe(0);
});

/** Each offline saved meal's second line: what's shown, and what a screen reader hears. */
const details = () =>
	page.$$eval('main li .detail', (all) =>
		all.map((one) => {
			const heard = one.cloneNode(true) as Element;
			heard.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
			return [one, heard].map((each) => each.textContent!.replace(/\s+/g, ' ').trim());
		})
	);

test.each([false, true])(
	'offline, Saved meals explains the + only when a meal has one (%s)',
	async (withGap) => {
		const values = { calories: null, protein: null, carbs: null, fat: null, saturatedFat: null };
		const others = { sugar: null, fibre: null, salt: null, alcohol: null, caffeine: null };
		const unknown = { name: 'Chutney', amount: null, amountUnit: null, isEstimate: false };
		const chutney = { kind: 'typed' as const, ...unknown, ...values, ...others };
		const milk = eatOften(ann, 'Oat milk');
		saveMeal(db, ann, { name: 'All unknown', items: [chutney] });
		saveMeal(db, ann, { name: 'Known', items: [drink(milk, 100)] });
		if (withGap) saveMeal(db, ann, { name: 'With a gap', items: [drink(milk, 100), chutney] });
		await use();
		await site.set('stopped');
		await reopen('/meals?meal=lunch');
		await see('All unknown');

		const rows = await details();
		expect(rows).toHaveLength(withGap ? 3 : 2);
		expect(rows).toContainEqual(['1 item, Calories unknown', '1 item, Calories unknown']);
		expect(rows).toContainEqual(['1 item, 50 kcal', '1 item, 50 kcal']);
		if (withGap) {
			expect(rows).toContainEqual(['2 items, 50+ or more kcal', '2 items, 50 or more kcal']);
			await see("+ means a food's calories are unknown, so the total may be higher.");
		} else {
			expect(await text()).not.toContain('+ means');
		}
	}
);

test("a saved meal with a food that's gone says so, and + adds nothing", async () => {
	const milk = eatOften(ann, 'Oat milk');
	saveMeal(db, ann, { name: 'Usual', items: [drink(milk, 100)] });
	db.$client.pragma('foreign_keys = off');
	db.delete(createdFoods).where(eq(createdFoods.id, milk)).run();
	db.$client.pragma('foreign_keys = on');
	await use();
	await open('/add?meal=lunch');
	await tab('Saved meals');
	await see('Has a food that no longer exists');

	await press('button[aria-label="Add Usual"]');

	await see('Usual has a food that no longer exists.');
	expect(onServer(ann)).toEqual([]);
});

test('+ on a recipe adds one portion, and then its panel opens on the last amount', async () => {
	const milk = eatOften(ann, 'Oat milk');
	const ingredients = [{ source: 'created' as const, foodId: milk, amount: 700 }];
	saveRecipe(db, ann, { name: 'Porridge', portions: 2, cookedWeight: null, ingredients });
	await use();
	await open('/add?meal=lunch');
	await tab('Recipes');
	await see('1 portion, 350 g, 175 kcal');

	// Held back, so that the panel is first opened before the page has the entry from the server.
	const reloadPath = '/add/__data.json?meal=lunch&x-sveltekit-invalidated=01';
	const reload = site.hold(reloadPath);
	await press('button[aria-label="Add Porridge"]');
	await see('Added Porridge to lunch');
	await stored([{ name: 'Porridge', amount: 350, amountUnit: 'g', calories: 175 }]);
	expect(pathname()).toBe('/add');
	await reload.answered;
	await openRow('Porridge');
	await see('Last time you had 350 g');
	expect(await amount()).toBe('1');
	await closePanel();

	const reloaded = page.waitForResponse(site.origin + reloadPath);
	reload.release();
	await reloaded;
	await openRow('Porridge');
	await see('Last time you had 350 g');
	expect(await amount()).toBe('1');
	await press(inPanel('button[aria-label="More"]'));
	await press(inPanel('button[type="submit"]'));
	await vi.waitFor(() => expect(pathname()).toBe('/'), SOON);
	await stored([{ amount: 350 }, { amount: 525 }]);
});

test("a recipe's panel follows + and Undo before the page has loaded again", async () => {
	const milk = eatOften(ann, 'Oat milk');
	const ingredients = [{ source: 'created' as const, foodId: milk, amount: 700 }];
	saveRecipe(db, ann, { name: 'Porridge', portions: 2, cookedWeight: null, ingredients });
	await use();
	await open('/add?meal=lunch');
	await tab('Recipes');
	const reloadPath = '/add/__data.json?meal=lunch&x-sveltekit-invalidated=01';
	/** Does something that reloads the page's data, and looks before and after it arrives. */
	async function aroundReload(act: () => Promise<void>, look: () => Promise<void>) {
		const reload = site.hold(reloadPath);
		await act();
		await reload.answered;
		await look();
		const reloaded = page.waitForResponse(site.origin + reloadPath);
		reload.release();
		await reloaded;
		await look();
	}
	const add = async () => {
		await press('button[aria-label="Add Porridge"]');
		await see('Added Porridge to lunch');
	};
	const undo = () => press('.message .undo');
	const opensOn = (stepper: string, last?: string) => async () => {
		await openRow('Porridge');
		await see('1 portion is 350 g');
		expect(await amount()).toBe(stepper);
		if (last) await see(`Last time you had ${last}`);
		else expect(await text()).not.toContain('Last time you had');
		await closePanel();
	};

	// Never logged before, so Undo goes back to one portion.
	await aroundReload(add, opensOn('1', '350 g'));
	await aroundReload(undo, opensOn('1'));
	await stored([]);

	// Logged before in a different amount.
	await openRow('Porridge');
	await press(inPanel('button[aria-label="More"]'));
	await press(inPanel('button[type="submit"]'));
	await vi.waitFor(() => expect(pathname()).toBe('/'), SOON);
	await stored([{ amount: 525 }]);
	await open('/add?meal=lunch');
	await tab('Recipes');
	await aroundReload(add, opensOn('1', '350 g'));
	await aroundReload(undo, opensOn('1.5', '525 g'));
	await stored([{ amount: 525 }]);
});

test('the panel opens on the last amount, not the usual one, on and offline', async () => {
	const milk = eatOften(ann, 'Soya drink');
	eatAgain(milk, 'Soya drink', 200, 'breakfast');
	eatAgain(milk, 'Soya drink', 330, 'dinner');
	await use();
	await open('/add?meal=breakfast');
	await see('200 ml, 100 kcal');
	await openRow('Soya drink');
	await see('Last time you had 330 ml');
	expect(await amount()).toBe('330');
	await closePanel();

	// + adds the usual amount, and then that's the last one.
	// Held back, so that the panel is first opened before the page has the entry from the server.
	const reloadPath = '/add/__data.json?meal=breakfast&x-sveltekit-invalidated=01';
	const reload = site.hold(reloadPath);
	await press('button[aria-label="Add Soya drink"]');
	await stored([{ amount: 200 }]);
	await reload.answered;
	await vi.waitFor(async () => expect(await queued()).toMatchObject([{ state: 'sent' }]), SOON);
	await openRow('Soya drink');
	await see('Last time you had 200 ml');
	await closePanel();
	const reloaded = page.waitForResponse(site.origin + reloadPath);
	reload.release();
	await reloaded;
	await openRow('Soya drink');
	await see('Last time you had 200 ml');
	await closePanel();
	await press('.message .undo');
	await stored([]);

	await typeQuery('soya drink');
	await see('50 kcal per 100 ml');
	await openRow('Soya drink');
	await see('Last time you had 330 ml');

	await open('/');
	await seeNothingLogged();
	await site.set('stopped');
	await reopen('/add?meal=breakfast');
	await openRow('Soya drink');
	await see('Last time you had 330 ml');
	expect(await amount()).toBe('330');
});

test('"Often at" credits Open Food Facts, and Saved meals and Recipes do not', async () => {
	const food = { barcode: '5012345678900', name: 'Oat bar', per: 'g', calories: 450 } as const;
	const offFoodId = db.insert(offFoods).values(food).returning().get().id;
	const eaten = { name: food.name, offFoodId, amount: 40, amountUnit: 'g', calories: 180 } as const;
	const entry = { userId: ann, day: ago(2), meal: 'breakfast', addedBy: 'person' } as const;
	addLogEntry(db, { ...entry, ...eaten, id: crypto.randomUUID(), isEstimate: false });
	const item = { source: 'off' as const, foodId: offFoodId, amount: 40 };
	saveMeal(db, ann, { name: 'Elevenses', items: [{ kind: 'food', ...item }] });
	saveRecipe(db, ann, { name: 'Flapjacks', portions: 2, cookedWeight: null, ingredients: [item] });
	await use();
	await open('/add?meal=breakfast');
	await see('Oat bar');
	await see('Contains information from');

	await tab('Saved meals');
	await see('Elevenses');
	expect(await text()).not.toContain('Contains information from');

	await tab('Recipes');
	await see('Flapjacks');
	expect(await text()).not.toContain('Contains information from');
});

test('what was typed and the list are still there after a search and a panel', async () => {
	eatOften(ann, 'Hazelnut milk');
	saveMeal(db, ann, { name: 'Usual', items: [drink(eatOften(ann, 'Juice'), 100)] });
	await use();
	await open('/add?meal=lunch');
	await tab('Saved meals');
	await typeQuery('hazelnut');
	await openRow('Hazelnut milk');
	await page.waitForSelector(inPanel('.stepper'));
	await press(inPanel('button[aria-label="Close"]'));

	expect(await page.$eval('.search input', (input) => (input as HTMLInputElement).value)).toBe(
		'hazelnut'
	);
	await see('50 kcal per 100 ml');
	expect(await text()).not.toContain('Usual');
	expect(site.requests.join()).not.toContain('searchOff');

	await page.$eval('.search input', (input) => {
		(input as HTMLInputElement).value = '';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await see('Usual');
	await gone('50 kcal per 100 ml');
	expect(onServer(ann, today)).toEqual([]);
});
