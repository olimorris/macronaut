/** Saving what the editor sends, for a new recipe and a changed one. */
import { fail } from '@sveltejs/kit';
import type { Db } from '#lib/server/db/index.ts';
import { findRecipe, ingredientsSchema, saveRecipe } from '#lib/server/recipes/index.ts';
import { readAmount } from '#lib/ui/food-unit.ts';
import { parseNumber } from '#lib/ui/format.ts';

const refuse = (message: string) => fail(400, { message });

/** A failure to show, or the recipe's ID. Undefined if it isn't this person's to change. */
export async function save(db: Db, userId: number, request: Request, id?: number) {
	const form = await request.formData();
	const field = (name: string) => String(form.get(name) ?? '');
	let sent: unknown;
	try {
		sent = JSON.parse(field('ingredients'));
	} catch {
		return { failed: refuse("That couldn't be saved.") };
	}
	const ingredients = ingredientsSchema.safeParse(sent);
	if (!ingredients.success) return { failed: refuse("Check the ingredients' amounts.") };

	// Read in the unit the field was in. If it still says what it showed, the saved weight stays.
	const unit = field('unit') === 'oz' ? 'oz' : 'g';
	const before = id === undefined ? null : (findRecipe(db, userId, id)?.cookedWeight ?? null);
	const untouched =
		form.has('shown-cookedWeight') && field('cookedWeight') === field('shown-cookedWeight');
	const cookedWeight = untouched ? before : readAmount(field('cookedWeight'), 'g', unit);

	const saved = saveRecipe(db, userId, {
		id,
		name: field('name'),
		// An empty or unreadable number is refused with the other wrong ones.
		portions: parseNumber(field('portions')) ?? NaN,
		cookedWeight,
		ingredients: ingredients.data
	});
	if (saved && 'problem' in saved) return { failed: refuse(saved.problem) };
	return saved;
}
