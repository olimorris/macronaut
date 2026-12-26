/**
 * The sums for an amount of a food. The amount panel shows them and the server saves them, so both
 * use this and can't disagree.
 */
import { fine, whole } from './format.ts';

/** A food's per-100 value for the amount eaten. Unknown stays unknown, never zero. */
export const forAmount = (per100: number | null, amount: number) =>
	per100 === null ? null : (per100 * amount) / 100;

/** Such as "148 kcal", or "Calories unknown". */
export const kcal = (value: number | null) =>
	value === null ? 'Calories unknown' : `${whole(value)} kcal`;

/** Such as "200 g". */
export const quantity = (amount: number, unit: 'g' | 'ml') => `${fine(amount)} ${unit}`;

/** The next amount down in steps, tens unless told otherwise. It never reaches zero. */
export function less(amount: number, step = 10) {
	const down = Math.ceil(amount / step) * step - step;
	return down > 0 ? down : amount;
}

export const more = (amount: number, step = 10) => Math.floor(amount / step) * step + step;
