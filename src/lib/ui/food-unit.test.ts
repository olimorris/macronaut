import { expect, test } from 'vitest';
import { amountField, amountText, readAmount } from './food-unit.ts';

test.each([
	['g', 'g', 100, '100 g', '100'],
	['g', 'oz', 100, '3.5 oz', '3.53'],
	['ml', 'g', 330, '330 ml', '330'],
	['ml', 'oz', 330, '11.2 fl oz', '11.16']
] as const)('an amount in %s with %s on', (measure, unit, amount, read, field) => {
	expect(amountText(amount, measure, unit)).toBe(read);
	expect(amountField(amount, measure, unit)).toBe(field);
});

test('what is typed in ounces is converted without rounding', () => {
	expect(readAmount('4', 'g', 'oz')).toBe(113.3980925);
	expect(readAmount('8', 'ml', 'oz')).toBe(236.588);
	expect(amountText(113.3980925, 'g', 'oz')).toBe('4 oz');
	expect(amountText(236.588, 'ml', 'oz')).toBe('8 fl oz');
});

test('a field left as it was gives back the saved amount, and any other is read', () => {
	expect(readAmount('3.53', 'g', 'oz', 100)).toBe(100);
	expect(readAmount('3.54', 'g', 'oz', 100)).toBeCloseTo(100.357, 2);
	expect(readAmount('', 'g', 'oz', 100)).toBeNull();
	expect(readAmount('four', 'g', 'oz', 100)).toBeNaN();
});
