import type { Nutrient } from './nutrition.ts';

/** In the order of a label. A `part` is some of the value above it. */
export const LABEL_VALUES: { nutrient: Nutrient; label: string; unit: string; part?: boolean }[] = [
	{ nutrient: 'calories', label: 'Calories', unit: 'kcal' },
	{ nutrient: 'protein', label: 'Protein', unit: 'g' },
	{ nutrient: 'carbs', label: 'Carbs', unit: 'g' },
	{ nutrient: 'sugar', label: 'Sugar', unit: 'g', part: true },
	{ nutrient: 'fat', label: 'Fat', unit: 'g' },
	{ nutrient: 'saturatedFat', label: 'Saturated fat', unit: 'g', part: true },
	{ nutrient: 'fibre', label: 'Fibre', unit: 'g' },
	{ nutrient: 'salt', label: 'Salt', unit: 'g' },
	{ nutrient: 'alcohol', label: 'Alcohol', unit: 'g' },
	{ nutrient: 'caffeine', label: 'Caffeine', unit: 'mg' }
];
