import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { openDatabase, type Db } from '../db';
import { addUser } from '../db/testing';
import { addLogEntry } from '../log/entries';
import { findMatches } from '../mcp/search-foods';
import { setCountry, type Country } from './country';
import { loadCofidFoods } from './cofid';
import { searchFoods } from './search';
import { foodSources, type FoodSource, type SourceFood } from './sources';

let db: Db;
let userId: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	userId = addUser(db);
});

afterEach(() => {
	db.$client.close();
});

const unknown = {
	calories: null,
	protein: null,
	carbs: null,
	fat: null,
	saturatedFat: null,
	sugar: null,
	fibre: null,
	salt: null,
	alcohol: null,
	caffeine: null
};

/** A made-up source. Foods named in `portioned` have a portion. */
function source(
	name: string,
	country: 'uk' | 'us' | undefined,
	foodNames: string[],
	portioned: string[] = []
): FoodSource {
	const foods: SourceFood[] = foodNames.map((food, i) => ({
		id: i + 1,
		name: food,
		per: 'g',
		...unknown
	}));
	return {
		name,
		country,
		foods: () => foods,
		portions: () =>
			foods
				.filter((food) => portioned.includes(food.name))
				.map((food) => ({ foodId: food.id, name: '1 cup', multiplier: 2 }))
	};
}

const app = (query: string, sources: FoodSource[], country: Country, limit?: number) => {
	setCountry(db, userId, country);
	return searchFoods(db, userId, query, { sources, limit, countryAfter: 'head' }).map(
		(food) => food.name
	);
};

const claude = (query: string, sources: FoodSource[], country: Country) => {
	setCountry(db, userId, country);
	return searchFoods(db, userId, query, { sources }).map((food) => food.name);
};

const milk = [
	source('cofid', 'uk', ['Milk, semi-skimmed, pasteurised', 'Milk chocolate']),
	source('usda', 'us', ['Milk, whole'], ['Milk, whole'])
];

test('a food named for what was typed comes first, by country, whatever its portions and words', () => {
	expect(app('milk', milk, 'uk')).toEqual([
		'Milk, semi-skimmed, pasteurised',
		'Milk, whole',
		'Milk chocolate'
	]);
	expect(app('milk', milk, 'us')).toEqual([
		'Milk, whole',
		'Milk, semi-skimmed, pasteurised',
		'Milk chocolate'
	]);
});

test("the other country's food comes first when the start of its name matches better", () => {
	const sources = [
		source('cofid', 'uk', ['Cheese grits, baked']),
		source('usda', 'us', ['Grits, cooked'])
	];

	expect(app('grits', sources, 'uk')).toEqual(['Grits, cooked', 'Cheese grits, baked']);
});

test('a part-typed word counts before the country does', () => {
	const sources = [source('cofid', 'uk', ['Peach, raw']), source('usda', 'us', ['Pea, raw'])];

	expect(app('pea', sources, 'uk')).toEqual(['Pea, raw', 'Peach, raw']);
});

test("the person's country decides which foods make the limit", () => {
	const many = Array.from({ length: 25 }, (_, i) => `Milk, kind ${i}`);
	const sources = [
		source('usda', 'us', many, many),
		source('cofid', 'uk', ['Milk, zebu, raw, as sold'])
	];

	expect(app('milk', sources, 'uk', 20)[0]).toBe('Milk, zebu, raw, as sold');
	expect(app('milk', sources, 'uk', 20)).toHaveLength(20);
});

test.each(['uk', 'us'] as const)(
	"foods from a source without a country are placed as the %s person's own",
	(country) => {
		const other = country === 'uk' ? 'us' : 'uk';
		const sources = [
			source('other', other, ['Soup, a']),
			source('off', undefined, ['Soup, b']),
			source('created', undefined, ['Soup, c']),
			source('recipe', undefined, ['Soup, d']),
			source('own', country, ['Soup, e'])
		];

		expect(app('soup', sources, country)).toEqual([
			'Soup, b',
			'Soup, c',
			'Soup, d',
			'Soup, e',
			'Soup, a'
		]);
	}
);

test('with Other, neither country is put down', () => {
	expect(app('milk', milk, 'other')).toEqual([
		'Milk, whole',
		'Milk, semi-skimmed, pasteurised',
		'Milk chocolate'
	]);
});

test("Claude's order uses the country only between equal ranks", () => {
	const sources = [
		source('usda', 'us', ['Milk, goat', 'Milk, soya'], ['Milk, soya']),
		source('cofid', 'uk', ['Milk, whole'])
	];

	// "Milk, soya" has portions, so it outranks the rest.
	expect(claude('milk', sources, 'uk')).toEqual(['Milk, soya', 'Milk, whole', 'Milk, goat']);
	expect(claude('milk', sources, 'other')).toEqual(['Milk, soya', 'Milk, goat', 'Milk, whole']);
});

describe('the built-in foods', () => {
	beforeEach(() => {
		loadCofidFoods(db);
	});

	test("the app's sources have their countries", () => {
		expect(foodSources.map((s) => [s.name, s.country])).toEqual([
			['cofid', 'uk'],
			['usda', 'us'],
			['off', undefined],
			['created', undefined],
			['recipe', undefined]
		]);
	});

	test("a logged food from the other country is first, but Claude doesn't put it first", () => {
		setCountry(db, userId, 'us');
		const names = searchFoods(db, userId, 'milk', { limit: 1000 });
		const last = names.at(-1)!;
		addLogEntry(db, {
			userId,
			day: '2026-12-30',
			meal: 'lunch',
			addedBy: 'person',
			isEstimate: false,
			calories: 100,
			cofidFoodId: last.id
		});

		const [first] = searchFoods(db, userId, 'milk', { loggedFirst: true, countryAfter: 'head' });

		expect(first.id).toBe(last.id);
		expect(findMatches(db, userId, 'milk').foods[0].id).not.toBe(`cofid-${last.id}`);
	});
});
