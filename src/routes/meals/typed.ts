/** A typed-in item going into the fields of `DirectEntry`, and coming back out. */
import type { TypedItem } from '#lib/server/meals/index.ts';
import { editable, parseNumber } from '#lib/ui/format.ts';

const TYPED = ['calories', 'protein', 'carbs', 'fat'] as const;
/** The values with no field. */
const OTHERS = ['saturatedFat', 'sugar', 'fibre', 'salt'] as const;

export const startFields = (item: TypedItem) => ({
	name: item.name ?? '',
	amount: editable(item.amount),
	...(Object.fromEntries(TYPED.map((nutrient) => [nutrient, editable(item[nutrient])])) as Record<
		(typeof TYPED)[number],
		string
	>)
});

/**
 * The item the fields make, changed from `old` if there was one. As on Today, a new amount scales
 * the values that weren't typed, and a field left as it was keeps its exact value.
 */
export function typedFrom(fields: Record<string, string>, old?: TypedItem): TypedItem {
	const shown: Record<string, string> = old ? startFields(old) : {};
	const changed = (name: string) => fields[name] !== shown[name];

	const amount = old?.amountUnit && changed('amount') ? parseNumber(fields.amount) : old?.amount;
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
		isEstimate: old?.isEstimate ?? false
	};
	for (const nutrient of [...TYPED, ...OTHERS]) {
		const value = old?.[nutrient] ?? null;
		item[nutrient] = value === null ? null : value * scale;
	}
	for (const nutrient of TYPED) {
		if (changed(nutrient)) item[nutrient] = parseNumber(fields[nutrient]);
	}
	item.entered = item.calories !== null;
	return item;
}
