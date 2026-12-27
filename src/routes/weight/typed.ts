import { parseNumber } from '#lib/ui/format.ts';
import { weightFields, type WeightUnit } from '#lib/ui/weight.ts';

/** What's in the fields for a weight, and the unit they're in. */
export interface Typed {
	/** Kept with the values, because the setting can change on another device. */
	unit: WeightUnit;
	/** The number in the stepper, null while it isn't one. Undefined when there are boxes instead. */
	amount?: number | null;
	/** One for each of `weightFields`. */
	boxes: string[];
}

/** What the fields start with. A first weight has nothing to step from, so it gets a box. */
export function typedFrom(unit: WeightUnit, kg?: number): Typed {
	const boxes = weightFields(unit, kg).map(({ shown }) => shown);
	if (unit === 'st' || kg === undefined) return { unit, boxes };
	return { unit, amount: parseNumber(boxes[0]), boxes: [] };
}
