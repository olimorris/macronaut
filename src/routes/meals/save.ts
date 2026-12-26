/** Saving what the editor sends, for a new meal and a changed one. */
import { fail } from '@sveltejs/kit';
import type { Db } from '#lib/server/db/index.ts';
import { itemsSchema, saveMeal } from '#lib/server/meals/index.ts';

export const refuse = (message: string) => fail(400, { message });

/** Returns a failure to show, or undefined once it's saved. False if the meal isn't theirs. */
export async function save(db: Db, userId: number, request: Request, id?: number) {
	const form = await request.formData();
	let sent: unknown;
	try {
		sent = JSON.parse(String(form.get('items')));
	} catch {
		return refuse("That couldn't be saved.");
	}
	const items = itemsSchema.safeParse(sent);
	if (!items.success) return refuse('Check the items. Typed-in ones need calories.');

	const name = String(form.get('name') ?? '');
	const saved = saveMeal(db, userId, { id, name, items: items.data });
	if (!saved) return false;
	if ('problem' in saved) return refuse(saved.problem);
}
