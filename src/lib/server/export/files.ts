/** The files a person can download. They're given rows, and know nothing about requests. */
import { MEAL_LABELS } from '../../ui/meals.ts';
import type { LogEntry } from '../log/entries.ts';
import type { Weight } from '../weight/weights.ts';
import { csv } from './csv.ts';

/** A row for each entry, in the order given, with the values saved on the entry. */
export function foodLogCsv(entries: LogEntry[]): string {
	return csv(
		[
			'Date',
			'Meal',
			'Food',
			'Amount',
			'Amount unit',
			'Calories (kcal)',
			'Protein (g)',
			'Carbs (g)',
			'Fat (g)',
			'Saturated fat (g)',
			'Sugar (g)',
			'Fibre (g)',
			'Salt (g)',
			'Alcohol (g)',
			'Caffeine (mg)',
			'Estimate',
			'Added by AI'
		],
		entries.map((entry) => [
			entry.day,
			MEAL_LABELS[entry.meal],
			entry.name,
			entry.amount,
			entry.amountUnit,
			entry.calories,
			entry.protein,
			entry.carbs,
			entry.fat,
			entry.saturatedFat,
			entry.sugar,
			entry.fibre,
			entry.salt,
			entry.alcohol,
			entry.caffeine,
			entry.isEstimate ? 'Yes' : null,
			entry.addedBy === 'ai' ? 'Yes' : null
		])
	);
}

/** A row for each weight, in the order given. It's always in kg. */
export function weightsCsv(weights: Weight[]): string {
	return csv(
		['Date', 'Time', 'Weight (kg)'],
		weights.map(({ day, time, kg }) => [day, time, kg])
	);
}
