import { z } from 'zod';
import { MEALS } from '../../ui/meals.ts';
import type { Db } from '../db/index.ts';
import { findEntry, removeEntry, updateEntry } from '../log/entries.ts';
import type { Nutrition } from '../log/nutrition.ts';
import {
	amount,
	describeLogged,
	eachNutrient,
	givenNutrition,
	loggedOutput,
	Refused
} from './values.ts';

const entryId = z.string().max(100).describe('From read_day, or from the reply when it was logged');

export const editInput = z.strictObject({
	entryId,
	meal: z.enum(MEALS).optional().describe('The meal to move it to'),
	amount: amount
		.optional()
		.describe("The new amount, in the entry's own unit. Its values scale to match."),
	nutrition: z
		.strictObject(
			eachNutrient((nutrient) =>
				z.union([givenNutrition[nutrient].unwrap(), z.literal('unknown')]).optional()
			)
		)
		.optional()
		.describe(
			'New values for all of what was eaten. Only for an entry whose isEstimate is true. Ones ' +
				'left out stay as they are.'
		)
});

export const editOutput = z.object({ entry: loggedOutput });

export const removeInput = z.strictObject({ entryId });

export const removeOutput = z.object({
	result: z.enum(['removed', 'there is no such entry, so nothing was removed'])
});

export function editEntry(
	db: Db,
	userId: number,
	{ entryId, meal, amount, nutrition }: z.infer<typeof editInput>
): z.infer<typeof editOutput> {
	const entry = findEntry(db, userId, entryId);
	if (!entry) throw new Refused('There is no entry with this ID. Use read_day to find it.');

	const values: Partial<Nutrition> = {};
	for (const [nutrient, value] of Object.entries(nutrition ?? {})) {
		if (value !== undefined)
			values[nutrient as keyof Nutrition] = value === 'unknown' ? null : value;
	}
	const hasValues = Object.keys(values).length > 0;

	if (meal === undefined && amount === undefined && !hasValues) {
		throw new Refused('Nothing was changed. Give a meal, an amount or, for an estimate, values.');
	}
	if (hasValues && !entry.isEstimate) {
		throw new Refused(
			'Nothing was changed. Values can only be changed on an estimate. For this entry, change ' +
				'the amount, or remove it and log the right food.'
		);
	}
	if (amount !== undefined && entry.amount === null) {
		throw new Refused('Nothing was changed. This entry has no amount to change.');
	}

	updateEntry(db, userId, entryId, { meal, amount, nutrition: values });
	return { entry: describeLogged(findEntry(db, userId, entryId)!) };
}

/** Removing one that's already gone is a success, as it is in the app (ADR 0013). */
export const removeEntryFor = (
	db: Db,
	userId: number,
	{ entryId }: z.infer<typeof removeInput>
): z.infer<typeof removeOutput> => ({
	result: removeEntry(db, userId, entryId)
		? 'removed'
		: 'there is no such entry, so nothing was removed'
});
