/**
 * How amounts of food are shown and typed in. They're always saved in g and ml, so nothing here is
 * rounded before it's saved.
 */
import { editable, fine, parseNumber } from './format.ts';

/** `oz` is ounces for a food measured in g, and US fluid ounces for one measured in ml. */
export const FOOD_UNITS = ['g', 'oz'] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];

/** What a food's values and amounts are measured in. */
export type Measure = 'g' | 'ml';

const PER_OUNCE: Record<Measure, number> = { g: 28.349523125, ml: 29.5735 };

/** The unit to put beside a number, such as "fl oz". */
export function unitName(measure: Measure, unit: FoodUnit) {
	if (unit === 'g') return measure;
	return measure === 'g' ? 'oz' : 'fl oz';
}

/** The number of the person's unit in an amount. */
export const inUnit = (amount: number, measure: Measure, unit: FoodUnit) =>
	unit === 'g' ? amount : amount / PER_OUNCE[measure];

/** The g or ml in a number of the person's unit. */
export const fromUnit = (value: number, measure: Measure, unit: FoodUnit) =>
	unit === 'g' ? value : value * PER_OUNCE[measure];

/** An amount as it's read, such as "200 g" or "3.5 oz". */
export const amountText = (amount: number, measure: Measure, unit: FoodUnit) =>
	`${fine(inUnit(amount, measure, unit))} ${unitName(measure, unit)}`;

/** An amount as it's put in a field to be edited. Empty when there's none. */
export const amountField = (amount: number | null, measure: Measure, unit: FoodUnit) =>
	editable(amount === null ? null : inUnit(amount, measure, unit));

/**
 * The g or ml typed in an amount field, as `parseNumber` reads it. A field that still says what it
 * showed for the saved amount gives that amount back exactly.
 */
export function readAmount(
	text: string,
	measure: Measure,
	unit: FoodUnit,
	saved: number | null = null
): number | null {
	if (saved !== null && text.trim() === amountField(saved, measure, unit)) return saved;
	const typed = parseNumber(text);
	return typed === null ? null : fromUnit(typed, measure, unit);
}
