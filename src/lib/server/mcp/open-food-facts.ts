/** Finding a product in Open Food Facts, for an AI whose food isn't in Macronaut. See ADR 0048. */
import { z } from 'zod';
import { readBarcode } from '../../ui/barcode.ts';
import type { Db } from '../db/index.ts';
import { lookUp, NoAnswer, searchOpenFoodFacts } from '../open-food-facts/index.ts';
import { brand, creditFor, describeFood, foodOutput, OFF_CREDIT } from './search-foods.ts';
import { numberOrUnknown, orUnknown, Refused, UNITS } from './values.ts';

export const searchOffInput = z.object({
	query: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.describe('The brand and the food together, such as "Sainsbury\'s houmous"')
});

export const searchOffOutput = z.object({
	matches: z.array(
		z.object({
			barcode: z.string().describe('What look_up_barcode takes'),
			name: z.string(),
			brand,
			unit: z.enum(['g', 'ml']),
			caloriesPer100: numberOrUnknown.describe('In kcal, for 100 of the unit')
		})
	),
	notes: z.array(z.string())
});

export const barcodeInput = z.object({
	barcode: z.string().describe('The digits of the barcode'),
	fromOpenFoodFacts: z
		.boolean()
		.optional()
		.describe(
			'True only when the barcode came from search_open_food_facts. Leave it out for one that was ' +
				'read from a packet or typed.'
		)
});

export const barcodeOutput = z.object({
	units: z.string(),
	result: z.enum(['found', 'not found']),
	food: foodOutput.optional().describe('Left out when nobody has the barcode'),
	notes: z.array(z.string())
});

/** Open Food Facts' own matches for some words. None of them is saved. */
export async function searchOff(
	_db: Db,
	_userId: number,
	{ query }: z.infer<typeof searchOffInput>
): Promise<z.infer<typeof searchOffOutput>> {
	const matches = await orRefused(searchOpenFoodFacts(query));
	return {
		matches: matches.map(({ barcode, name, brand, per, calories }) => ({
			barcode,
			name,
			...(brand && { brand }),
			unit: per,
			caloriesPer100: orUnknown(calories)
		})),
		notes:
			matches.length === 0
				? ['Open Food Facts has nothing for those words.']
				: [
						'Nothing was saved. If one of these is what was eaten, send its barcode to ' +
							'look_up_barcode with fromOpenFoodFacts set to true.',
						`These matches ${OFF_CREDIT}`
					]
	};
}

/** The food with a barcode, which is saved for everyone if it had to come from Open Food Facts. */
export async function lookUpBarcode(
	db: Db,
	userId: number,
	{ barcode: given, fromOpenFoodFacts }: z.infer<typeof barcodeInput>
): Promise<z.infer<typeof barcodeOutput>> {
	const barcode = readBarcode(given);
	if (!barcode) {
		throw new Refused("That isn't a barcode, so nothing was looked up. Check the digits.");
	}
	const found = await orRefused(lookUp(db, userId, barcode, { offOnly: fromOpenFoodFacts }));
	if (!found) {
		return {
			units: UNITS,
			result: 'not found',
			notes: ['Neither Macronaut nor Open Food Facts has a food with this barcode.']
		};
	}
	const food = describeFood(found);
	return {
		units: UNITS,
		result: 'found',
		food,
		notes: [
			'It was not logged. To log it, send its ID to log_food.',
			...creditFor({ foods: [food], savedMeals: [] })
		]
	};
}

/** Says why Open Food Facts didn't answer, so that an AI doesn't take it for "not found". */
async function orRefused<T>(asking: Promise<T>): Promise<T> {
	try {
		return await asking;
	} catch (error) {
		if (!(error instanceof NoAnswer)) throw error;
		const why =
			error.reason === 'limited'
				? 'Open Food Facts has been asked too many times this minute. Try again in a minute.'
				: 'Open Food Facts is down or too slow to answer.';
		throw new Refused(
			`${why} This doesn't mean that it doesn't have the product. Tell the person, and ask them ` +
				'before you log an estimate instead.'
		);
	}
}
