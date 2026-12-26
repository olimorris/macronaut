import { expect, test } from 'vitest';
import { foodName } from './food-name.ts';

test.each([
	['Pringles', 'Sour Cream & Onion', 'Pringles Sour Cream & Onion'],
	['Coca-Cola', 'Coca Cola Zero', 'Coca Cola Zero'],
	['NESTLÉ', 'Shreddies by Nestle', 'Shreddies by Nestle'],
	["Kellogg's", 'Kelloggs Corn Flakes', 'Kelloggs Corn Flakes'],
	// Part of a word, some of the words, or the words apart, isn't the brand.
	['Oat', 'Oatmeal', 'Oat Oatmeal'],
	['Green Giant', 'Giant sweetcorn', 'Green Giant Giant sweetcorn'],
	['Green Giant', 'Green beans, giant', 'Green Giant Green beans, giant'],
	['', 'Baked beans', 'Baked beans'],
	[null, 'Baked beans', 'Baked beans'],
	[undefined, 'Baked beans', 'Baked beans'],
	['-', 'Baked beans', 'Baked beans']
])('brand %j and name %j show as %j', (brand, name, shown) => {
	expect(foodName({ brand, name })).toBe(shown);
});
