import { eq } from 'drizzle-orm';
import { render } from 'svelte/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import { finishSignIn } from '#lib/server/auth/sign-in.ts';
import { Device, redirectOf } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { createdFoods, users } from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { addLogEntry, updateEntry } from '#lib/server/log/entries.ts';
import { addWeight } from '#lib/server/weight/weights.ts';
import Page from './+page.svelte';
import { GET as foodLog } from './food-log.csv/+server.ts';
import { GET as weightsFile } from './weights.csv/+server.ts';

let db: Db;
let ann: number;
let ben: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	ben = addUser(db);
});

afterEach(() => db.$client.close());

const FILES = {
	'/settings/export/food-log.csv': foodLog,
	'/settings/export/weights.csv': weightsFile
};
type Path = keyof typeof FILES;

const FOOD_HEADER =
	'Date,Meal,Food,Amount,Amount unit,Calories (kcal),Protein (g),Carbs (g),Fat (g),' +
	'Saturated fat (g),Sugar (g),Fibre (g),Salt (g),Alcohol (g),Caffeine (mg),Estimate,Added by AI';
const WEIGHT_HEADER = 'Date,Time,Weight (kg)';

/** Sends a request through the hook, signed in as someone or as nobody. */
async function request(path: Path, userId?: number, query = '') {
	const device = new Device();
	if (userId) {
		const user = db
			.select()
			.from(users)
			.all()
			.find(({ id }) => id === userId)!;
		finishSignIn(db, device.cookies, user);
	}
	return handle({
		event: device.event(path + query),
		resolve: async (event) => FILES[path](event as never) as Promise<Response>
	});
}

/** The file's lines after the byte order mark, without the last line end. */
async function lines(path: Path, userId = ann, query = '') {
	const bytes = Buffer.from(await (await request(path, userId, query)).arrayBuffer());
	expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
	const body = bytes.subarray(3).toString('utf8');
	expect(body.endsWith('\r\n')).toBe(true);
	return body.slice(0, -2).split('\r\n');
}

/** Saves an entry with a name, amount and calories, so the other nutrients are unknown. */
function log(userId: number, values: Partial<Parameters<typeof addLogEntry>[1]> = {}) {
	const id = crypto.randomUUID();
	addLogEntry(db, {
		id,
		userId,
		day: '2026-12-26',
		meal: 'lunch',
		addedBy: 'person',
		isEstimate: false,
		name: 'Oat bar',
		amount: 40,
		amountUnit: 'g',
		calories: 150,
		...values
	});
	return id;
}

const weigh = (userId: number, day: string, time: string, kg: number) =>
	addWeight(db, { userId, day, time, kg, source: 'typed' });

/** The names in the food log, in order. */
const names = async (userId = ann) =>
	(await lines('/settings/export/food-log.csv', userId)).slice(1).map((line) => line.split(',')[2]);

test.each([
	['/settings/export/food-log.csv', 'macronaut-food-log.csv'],
	['/settings/export/weights.csv', 'macronaut-weights.csv']
] as const)('%s is sent as the file %s', async (path, name) => {
	const reply = await request(path, ann);

	expect(reply.headers.get('content-type')).toBe('text/csv; charset=utf-8');
	expect(reply.headers.get('content-disposition')).toBe(`attachment; filename="${name}"`);
});

test.each(Object.keys(FILES) as Path[])('%s sends nothing to someone signed out', async (path) => {
	log(ann);
	weigh(ann, '2026-12-26', '07:00', 70);

	expect(await redirectOf(() => request(path))).toMatch(/^\/sign-in/);
});

test('with nothing saved, each file has only its header row', async () => {
	expect(await lines('/settings/export/food-log.csv')).toEqual([FOOD_HEADER]);
	expect(await lines('/settings/export/weights.csv')).toEqual([WEIGHT_HEADER]);
});

test('each person, the admin too, gets only their own, whatever the request says', async () => {
	db.update(users).set({ role: 'admin' }).where(eq(users.id, ann)).run();
	log(ann, { name: 'Porridge' });
	log(ben, { name: 'Toast' });
	weigh(ann, '2026-12-26', '07:00', 70);
	weigh(ben, '2026-12-26', '08:00', 90);
	const query = `?userId=${ben}&user=${ben}&id=${ben}`;

	const food = await lines('/settings/export/food-log.csv', ann, query);
	expect(food).toHaveLength(2);
	expect(food[1]).toContain('Porridge');
	expect(await names(ben)).toEqual(['Toast']);
	expect(await lines('/settings/export/weights.csv', ann, query)).toEqual([
		WEIGHT_HEADER,
		'2026-12-26,07:00,70'
	]);
	expect(await lines('/settings/export/weights.csv', ben)).toEqual([
		WEIGHT_HEADER,
		'2026-12-26,08:00,90'
	]);
});

test('entries go by day, then meal, then their order in the meal', async () => {
	log(ann, { name: 'next day', day: '2027-01-01', meal: 'breakfast' });
	log(ann, { name: 'snack', meal: 'snacks' });
	log(ann, { name: 'dinner', meal: 'dinner' });
	const moved = log(ann, { name: 'moved', meal: 'dinner', createdAt: new Date(500) });
	log(ann, { name: 'second lunch', createdAt: new Date(2000) });
	log(ann, { name: 'first lunch', createdAt: new Date(1000) });
	log(ann, { name: 'breakfast', meal: 'breakfast' });
	log(ann, { name: 'years ago', day: '2001-02-03', meal: 'snacks' });
	// It goes to the end of lunch, though it was added before the others there.
	updateEntry(db, ann, moved, { meal: 'lunch' });

	expect(await names()).toEqual([
		'years ago',
		'breakfast',
		'first lunch',
		'second lunch',
		'moved',
		'dinner',
		'snack',
		'next day'
	]);
});

test("an entry's saved values are written, with unknown ones empty and zero as 0", async () => {
	log(ann, {
		name: null,
		amount: null,
		amountUnit: null,
		calories: 1234.5,
		protein: 0,
		isEstimate: true
	});
	log(ann, {
		meal: 'dinner',
		name: 'Ale',
		amount: 568,
		amountUnit: 'ml',
		calories: 1,
		protein: 2,
		carbs: 3,
		fat: 4,
		saturatedFat: 5,
		sugar: 6,
		fibre: 7,
		salt: 8,
		alcohol: 9,
		caffeine: 10,
		addedBy: 'ai'
	});

	expect((await lines('/settings/export/food-log.csv')).slice(1)).toEqual([
		'2026-12-26,Lunch,,,,1234.5,0,,,,,,,,,Yes,',
		'2026-12-26,Dinner,Ale,568,ml,1,2,3,4,5,6,7,8,9,10,,Yes'
	]);
});

test("editing or deleting the food afterwards doesn't change what's exported", async () => {
	const food = db
		.insert(createdFoods)
		.values({ name: 'Oat bar', per: 'g', calories: 400, createdBy: ann })
		.returning()
		.get();
	log(ann, { createdFoodId: food.id });
	const before = await lines('/settings/export/food-log.csv');

	db.update(createdFoods).set({ name: 'New name', calories: 999 }).run();
	expect(await lines('/settings/export/food-log.csv')).toEqual(before);
	db.delete(createdFoods).run();
	expect(await lines('/settings/export/food-log.csv')).toEqual(before);
});

test.each([
	['accents', 'Crème fraîche', 'Crème fraîche'],
	['a comma', 'Beans, baked', '"Beans, baked"'],
	['quotes', 'The "best" pie', '"The ""best"" pie"'],
	['a line feed', 'Two\nlines', '"Two\nlines"'],
	['a carriage return', 'Two\rlines', '"Two\rlines"'],
	['=', '=HYPERLINK("http://example.com")', `"'=HYPERLINK(""http://example.com"")"`],
	['+', '+1', "'+1"],
	['-', '-1', "'-1"],
	['@', '@SUM(A1)', "'@SUM(A1)"],
	['a tab', '\tx', "'\tx"],
	['a leading carriage return', '\rx', `"'\rx"`]
])('a name with %s stays one safe cell', async (_, name, written) => {
	log(ann, { name });

	const reply = await request('/settings/export/food-log.csv', ann);
	const bytes = Buffer.from(await reply.arrayBuffer());

	expect(bytes.includes(Buffer.from(`,Lunch,${written},40,g,`, 'utf8'))).toBe(true);
});

test('weights go oldest first, in kg whatever unit the person picked', async () => {
	db.update(users).set({ weightUnit: 'st' }).run();
	weigh(ann, '2026-12-26', '21:00', 71.25);
	weigh(ann, '2025-03-01', '07:05', 80);
	weigh(ann, '2026-12-26', '07:00', 70.5);

	expect(await lines('/settings/export/weights.csv')).toEqual([
		WEIGHT_HEADER,
		'2025-03-01,07:05,80',
		'2026-12-26,07:00,70.5',
		'2026-12-26,21:00,71.25'
	]);
});

test('the page has a form for each file', () => {
	const { body } = render(Page);
	const forms = [...body.matchAll(/<form([^>]*)>(.*?)<\/form>/gs)].map(([, attributes, inside]) => [
		attributes.match(/action="([^"]*)"/)?.[1],
		inside.replace(/<[^>]*>/g, '').trim()
	]);

	expect(forms).toEqual([
		['/settings/export/food-log.csv', 'Download food log'],
		['/settings/export/weights.csv', 'Download weights']
	]);
});
