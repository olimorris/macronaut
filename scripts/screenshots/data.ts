/** A made-up week for the screenshots: one person, their targets, meals and weights. */
import { randomUUID } from 'node:crypto';
import { dayAfter, localDay } from '../../src/lib/offline/moment.ts';
import { createAccount } from '../../src/lib/server/auth/accounts.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { createdFoods, users } from '../../src/lib/server/db/schema.ts';
import { setGoal } from '../../src/lib/server/goals/goals.ts';
import { addLogEntry, type Meal } from '../../src/lib/server/log/entries.ts';
import { addWeight } from '../../src/lib/server/weight/weights.ts';

export const USERNAME = 'sam';
export const PASSWORD = 'made up for screenshots';

/** One that shops use for their own packets, so it's no real product. */
export const BARCODE = '2000000000008';

/** Per 100 of `per`: calories, protein, carbs and fat. Then the usual amount. */
const FOODS = {
	porridge: ['Porridge oats', 'g', 380, 11, 60, 8, 50],
	milk: ['Semi-skimmed milk', 'ml', 47, 3.5, 4.8, 1.7, 200],
	banana: ['Banana', 'g', 89, 1.1, 20, 0.3, 120],
	yogurt: ['Greek yoghurt', 'g', 97, 9, 4, 5, 150],
	blueberries: ['Blueberries', 'g', 57, 0.7, 14, 0.3, 80],
	coffee: ['Flat white', 'ml', 48, 2.8, 3.8, 2.5, 180],
	bread: ['Wholemeal bread', 'g', 235, 10, 41, 2.5, 80],
	eggs: ['Scrambled eggs', 'g', 155, 11, 1.5, 12, 130],
	soup: ['Lentil soup', 'g', 75, 4.5, 11, 1.5, 400],
	salad: ['Chicken salad', 'g', 130, 14, 4, 6.5, 320],
	apple: ['Apple', 'g', 52, 0.4, 12, 0.2, 150],
	almonds: ['Almonds', 'g', 600, 21, 7, 54, 25],
	salmon: ['Baked salmon', 'g', 210, 22, 0, 13, 140],
	rice: ['Brown rice, cooked', 'g', 132, 3, 28, 1, 180],
	broccoli: ['Broccoli', 'g', 34, 3, 3, 0.5, 120],
	pasta: ['Tomato pasta', 'g', 140, 5, 25, 2.5, 350],
	curry: ['Chickpea curry', 'g', 120, 5, 13, 5, 350],
	bar: ['Oat and raisin bar', 'g', 410, 7, 62, 14, 40]
} as const;

type Food = keyof typeof FOODS;

/** The rest of the nutrients, so that no total is marked as missing some. */
const rest = (carbs: number, fat: number) => ({
	saturatedFat: fat * 0.3,
	sugar: carbs * 0.3,
	fibre: carbs * 0.1,
	salt: 0.2,
	alcohol: 0,
	caffeine: 0
});

type Day = Record<Meal, Food[]>;

/** Six days ago first, today last. */
const WEEK: Day[] = [
	{
		breakfast: ['porridge', 'milk', 'banana', 'coffee'],
		lunch: ['soup', 'bread', 'apple'],
		dinner: ['salmon', 'rice', 'broccoli'],
		snacks: ['yogurt', 'almonds']
	},
	{
		breakfast: ['yogurt', 'blueberries', 'coffee'],
		lunch: ['salad', 'bread'],
		dinner: ['pasta', 'broccoli'],
		snacks: ['bar', 'banana']
	},
	{
		breakfast: ['porridge', 'milk', 'blueberries'],
		lunch: ['soup', 'bread', 'yogurt'],
		dinner: ['curry', 'rice'],
		snacks: ['apple', 'coffee']
	},
	{
		breakfast: ['eggs', 'bread', 'coffee'],
		lunch: ['salad', 'apple'],
		dinner: ['salmon', 'rice', 'broccoli'],
		snacks: ['yogurt', 'bar']
	},
	{
		breakfast: ['porridge', 'milk', 'banana', 'coffee'],
		lunch: ['soup', 'bread'],
		dinner: ['pasta', 'salad'],
		snacks: ['almonds', 'apple']
	},
	{
		breakfast: ['eggs', 'bread', 'coffee'],
		lunch: ['salad', 'yogurt', 'blueberries'],
		dinner: ['curry', 'rice'],
		snacks: ['bar']
	},
	{
		breakfast: ['porridge', 'milk', 'banana', 'coffee'],
		lunch: ['salad', 'bread'],
		dinner: ['salmon', 'rice', 'broccoli'],
		snacks: ['apple', 'almonds']
	}
];

/** About four months of weights, every third day, going gently down. */
const WEIGHTS = 42;

export async function seed(path: string, migrations: string) {
	const db = openDatabase(path, migrations);
	const account = { username: USERNAME, email: 'sam@example.com', password: PASSWORD };
	const made = await createAccount(db, { ...account, role: 'admin' }, () => true);
	if (!('user' in made)) throw new Error('The account was refused');
	const userId = made.user.id;
	const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
	db.update(users).set({ timeZone }).run();

	const today = localDay(new Date());
	const ago = (days: number) => dayAfter(today, -days)!;

	setGoal(db, userId, ago(WEEK.length - 1), { calories: 2200, protein: 130, carbs: 250, fat: 75 });

	const ids = new Map<Food, number>();
	for (const [key, [name, per, calories, protein, carbs, fat]] of Object.entries(FOODS)) {
		const macros = { calories, protein, carbs, fat, ...rest(carbs, fat) };
		const food = { name, per, ...macros, createdBy: userId };
		ids.set(key as Food, db.insert(createdFoods).values(food).returning().get().id);
	}
	const scanned = { name: 'Chocolate oat biscuits', per: 'g', barcode: BARCODE } as const;
	const values = { calories: 480, protein: 7, carbs: 62, fat: 22, ...rest(62, 22) };
	db.insert(createdFoods)
		.values({ ...scanned, ...values, createdBy: userId })
		.run();

	WEEK.forEach((meals, index) => {
		for (const [meal, foods] of Object.entries(meals) as [Meal, Food[]][]) {
			for (const key of foods) {
				const [name, unit, calories, protein, carbs, fat, amount] = FOODS[key];
				const share = (per100: number) => (per100 * amount) / 100;
				const others = Object.entries(rest(carbs, fat)).map(([key, value]) => [key, share(value)]);
				addLogEntry(db, {
					id: randomUUID(),
					userId,
					day: ago(WEEK.length - 1 - index),
					meal,
					addedBy: 'person',
					isEstimate: false,
					createdFoodId: ids.get(key),
					name,
					amount,
					amountUnit: unit,
					calories: share(calories),
					protein: share(protein),
					carbs: share(carbs),
					fat: share(fat),
					...Object.fromEntries(others)
				});
			}
		}
	});

	for (let index = 0; index < WEIGHTS; index++) {
		const before = WEIGHTS - 1 - index;
		// A wobble, as real weights have.
		const wobble = [0.3, -0.2, 0.1, -0.3, 0.2, 0, -0.1][index % 7];
		const kg = Math.round((78.4 + before * 0.11 + wobble) * 10) / 10;
		const time = `07:${String(5 + ((index * 7) % 30)).padStart(2, '0')}`;
		addWeight(db, { userId, kg, day: ago(before * 3), time, source: 'device' });
	}

	db.$client.close();
}
