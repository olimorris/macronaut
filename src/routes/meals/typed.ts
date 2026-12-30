/** A typed-in item going into the fields of `DirectEntry`, and coming back out. */
import type { TypedItem } from '#lib/server/meals/index.ts';
import { amountField, readAmount, type FoodUnit } from '#lib/ui/food-unit.ts';
import { editable, parseNumber } from '#lib/ui/format.ts';
import { NUTRIENTS, TYPED_IN } from '#lib/ui/nutrition.ts';

export const startFields = (item: TypedItem, unit: FoodUnit = 'g') => ({
	name: item.name ?? '',
	amount: amountField(item.amount, item.amountUnit ?? 'g', unit),
	...(Object.fromEntries(
		TYPED_IN.map((nutrient) => [nutrient, editable(item[nutrient])])
	) as Record<(typeof TYPED_IN)[number], string>)
});

/**
 * The item the fields make, changed from `old` if there was one. As on Today, a new amount scales
 * the values that weren't typed, and a field left as it was keeps its exact value.
 */
export function typedFrom(
	fields: Record<string, string>,
	old?: TypedItem,
	unit: FoodUnit = 'g'
): TypedItem {
	const shown: Record<string, string> = old ? startFields(old, unit) : {};
	const changed = (name: string) => fields[name] !== shown[name];

	const amount =
		old?.amountUnit && changed('amount')
			? readAmount(fields.amount, old.amountUnit, unit)
			: old?.amount;
	const scale = old?.amount && amount != null ? amount / old.amount : 1;

	const item: TypedItem = {
		kind: 'typed',
		name: fields.name || null,
		amount: amount ?? null,
		amountUnit: old?.amountUnit ?? null,
		calories: null,
		protein: null,
		carbs: null,
		fat: null,
		saturatedFat: null,
		sugar: null,
		fibre: null,
		salt: null,
		alcohol: null,
		caffeine: null,
		isEstimate: old?.isEstimate ?? false
	};
	for (const nutrient of NUTRIENTS) {
		const value = old?.[nutrient] ?? null;
		item[nutrient] = value === null ? null : value * scale;
	}
	for (const nutrient of TYPED_IN) {
		if (changed(nutrient)) item[nutrient] = parseNumber(fields[nutrient]);
	}
	item.entered = item.calories !== null;
	return item;
}
