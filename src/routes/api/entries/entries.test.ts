import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { createdFoods, offFoods } from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { deleteFood } from '#lib/server/foods/manage.ts';
import { entriesForDay, updateEntry } from '#lib/server/log/entries.ts';
import { logMeal, mealsToLog, saveMeal } from '#lib/server/meals/index.ts';
import { actions } from '../../add/+page.server.ts';
import { DELETE, POST } from './+server.ts';

let db: Db;
let ann: number;
let ben: number;
let milk: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const DAY = '2026-12-20';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	ben = addUser(db);
	milk = db
		.insert(createdFoods)
		.values({ name: 'Oat milk', per: 'ml', calories: 46, fat: 2, createdBy: ben })
		.returning()
		.get().id;
});

afterEach(() => db.$client.close());

/** Asks as whoever is signed in, and returns the status with the answer. */
async function ask(handler: typeof POST, signedIn: number, body: object) {
	const event = new Device().event('/api/entries');
	event.locals.user = { id: signedIn, username: 'Ann', role: 'member' };
	const request = new Request(event.url, { method: 'POST', body: JSON.stringify(body) });
	const reply = await handler(Object.assign(event, { request }) as never);
	return { status: reply.status, ...(await reply.json()) };
}

const entry = (changes: object = {}) => ({
	account: String(ann),
	id: crypto.randomUUID(),
	day: DAY,
	meal: 'lunch',
	item: { kind: 'food', source: 'created', foodId: milk, amount: 200 },
	kept: false,
	...changes
});

const entries = (userId = ann) => entriesForDay(db, userId, DAY);

test('a food with a brand is logged with it, and changing the brand leaves the entry', async () => {
	const { id: foodId } = db
		.insert(offFoods)
		.values({ barcode: '1', brand: 'Pringles', name: 'Sour Cream & Onion', per: 'g' })
		.returning()
		.get();
	await ask(POST, ann, entry({ item: { kind: 'food', source: 'off', foodId, amount: 30 } }));

	db.update(offFoods).set({ brand: 'Other' }).run();

	expect(entries()).toMatchObject([{ name: 'Pringles Sour Cream & Onion' }]);
});

test('sending one again stores it once and succeeds, even once its food is gone', async () => {
	const sent = entry();
	expect(await ask(POST, ann, sent)).toEqual({ status: 200, done: true });
	db.delete(createdFoods).where(eq(createdFoods.id, milk)).run();

	expect(await ask(POST, ann, sent)).toEqual({ status: 200, done: true });
	expect(entries()).toMatchObject([
		{ id: sent.id, meal: 'lunch', name: 'Oat milk', amount: 200, calories: 92, protein: null }
	]);
});

describe('one that was moved on the device while the server may have had it', () => {
	const move = (sent: object, changes: object) => ask(POST, ann, { ...sent, ...changes });
	const meals = () => entries().map(({ id, meal }) => [id, meal]);

	test('ends up once, at the end of its new meal, however often it is sent', async () => {
		const [sent, other] = [entry(), entry({ meal: 'dinner' })];
		await ask(POST, ann, sent);
		await ask(POST, ann, other);

		for (let time = 0; time < 2; time++) {
			const reply = await move(sent, { meal: 'dinner', movedFrom: ['lunch'] });
			expect(reply).toEqual({ status: 200, done: true });
			expect(meals()).toEqual([
				[other.id, 'dinner'],
				[sent.id, 'dinner']
			]);
		}
	});

	test('is stored in its new meal if the server never had it', async () => {
		const sent = entry({ meal: 'dinner', movedFrom: ['lunch'] });
		await ask(POST, ann, sent);
		expect(meals()).toEqual([[sent.id, 'dinner']]);
	});

	test('goes back to its place if the move was undone', async () => {
		const all = [entry(), entry(), entry()];
		for (const one of all) await ask(POST, ann, one);
		await move(all[1], { meal: 'dinner', movedFrom: ['lunch'] });

		const order = all.map(({ id }) => id);
		await move(all[1], { movedFrom: ['dinner'], order });

		expect(entries().map(({ id }) => id)).toEqual(order);
	});

	test("a late repeat doesn't undo a move made somewhere else", async () => {
		const sent = entry();
		await ask(POST, ann, sent);
		updateEntry(db, ann, sent.id, { meal: 'snacks' });

		await ask(POST, ann, sent);
		await move(sent, { meal: 'dinner', movedFrom: ['lunch'] });

		expect(meals()).toEqual([[sent.id, 'snacks']]);
	});
});

test('Add food repeats safely in the same way', async () => {
	const id = crypto.randomUUID();
	const add = () => {
		const event = new Device().event('/add', {
			...{ id, day: DAY, meal: 'lunch', source: 'created', foodId: `${milk}`, amount: '200' }
		});
		event.locals.user = { id: ann, username: 'Ann', role: 'member' };
		return actions.add(event as never);
	};
	expect(await add()).toBeUndefined();
	deleteFood(db, ben, milk);
	expect(await add()).toBeUndefined();
	expect(entries()).toHaveLength(1);
});

test('one whose food went before it was ever sent is refused', async () => {
	deleteFood(db, ben, milk);

	expect(await ask(POST, ann, entry())).toMatchObject({ status: 422, gone: true });
	expect(entries()).toEqual([]);
});

test.each([
	['a day that is not a date', { day: '2026-02-30' }],
	['an amount of zero', { item: { kind: 'food', source: 'created', foodId: 1, amount: 0 } }],
	['nothing that can be read', { item: null }]
])('%s is refused, not an error', async (_, changes) => {
	expect(await ask(POST, ann, entry(changes))).toMatchObject({ status: 422, gone: false });
});

test('nothing is stored or removed for anyone but whoever logged it', async () => {
	const sent = entry();
	expect((await ask(POST, ben, sent)).status).toBe(409);
	expect((await ask(POST, ben, { ...sent, account: undefined })).status).toBe(409);
	expect([entries(ann), entries(ben)]).toEqual([[], []]);

	await ask(POST, ann, sent);
	// Success here would have Ann's device forget it, with the entry still in her log.
	expect((await ask(DELETE, ben, sent)).status).toBe(409);
	expect(entries()).toHaveLength(1);
	expect((await ask(DELETE, ann, sent)).status).toBe(200);
	expect((await ask(DELETE, ann, sent)).status).toBe(200);
	expect(entries()).toEqual([]);
});

test('a saved meal sent from a device stores what logging it online would', async () => {
	const none = {
		saturatedFat: null,
		sugar: null,
		fibre: null,
		salt: null,
		alcohol: null,
		caffeine: 80
	};
	saveMeal(db, ann, {
		name: 'Usual',
		items: [
			{ kind: 'food', source: 'created', foodId: milk, amount: 150 },
			{
				...{ kind: 'typed', name: 'Stew', amount: 80, amountUnit: 'g', isEstimate: true },
				...{ calories: null, protein: 1, carbs: null, fat: 0, ...none, sugar: 3 }
			}
		]
	});
	// Hidden by its creator, it still logs from a saved meal.
	deleteFood(db, ben, milk);
	const [saved] = mealsToLog(db, ann);
	const id = () => crypto.randomUUID();

	for (const { food, values } of saved.toLog) {
		const item = food
			? { kind: 'food', source: food.source, foodId: food.foodId, amount: values.amount }
			: { kind: 'typed', ...values };
		const sent = entry({ item, kept: food?.kept ?? false });
		expect((await ask(POST, ann, sent)).status).toBe(200);
	}
	logMeal(db, ann, {
		...{ savedId: saved.id, day: DAY, meal: 'lunch' },
		entries: saved.itemIds.map((from) => ({ id: id(), from }))
	});

	const plain = entries().map((row) => ({ ...row, id: '', createdAt: null }));
	expect(plain).toHaveLength(4);
	expect(plain.slice(0, 2)).toEqual(plain.slice(2));
	expect(plain[0]).toMatchObject({ name: 'Oat milk', createdFoodId: milk });
	expect(plain[1]).toMatchObject({ name: 'Stew', alcohol: null, caffeine: 80 });
});

test('a typed-in entry from before alcohol and caffeine is stored with both unknown', async () => {
	const values = { calories: 300, protein: 4, carbs: null, fat: null };
	const others = { saturatedFat: null, sugar: 2, fibre: null, salt: null };
	const about = { name: 'Muffin', amount: null, amountUnit: null, isEstimate: false };

	const sent = entry({ item: { kind: 'typed', ...about, ...values, ...others } });

	expect(await ask(POST, ann, sent)).toEqual({ status: 200, done: true });
	expect(entries()).toMatchObject([{ ...about, ...values, alcohol: null, caffeine: null }]);
});
