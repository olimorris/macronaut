/** Storing entries that waited on someone's device. See `src/lib/offline/queue.ts`. */
import { z } from 'zod';
import { MEALS } from '../../ui/meals.ts';
import type { Db } from '../db/index.ts';
import { foodFinder, keptFinder } from '../foods/search.ts';
import { isDay } from '../goals/days.ts';
import { itemsSchema, logItem } from '../meals/index.ts';
import { findEntry } from './entries.ts';

const entrySchema = z.object({
	id: z.guid(),
	day: z.string().refine(isDay),
	meal: z.enum(MEALS),
	item: itemsSchema.element,
	/** The food came from a saved meal, so it's logged even if its creator has deleted it. */
	kept: z.boolean()
});

/** Shown to the person, with whether it's because the food is gone. */
export interface Refusal {
	refused: string;
	gone: boolean;
}

/**
 * Stores an entry as `/api/entries` was sent it, or says why it can't be. One that's already stored
 * is left as it is, before its food is looked up, because the food may have been deleted since.
 */
export function storeSentEntry(db: Db, userId: number, sent: unknown): Refusal | undefined {
	const read = entrySchema.safeParse(sent);
	if (!read.success) {
		return { refused: "Macronaut couldn't read this entry. Check its amount.", gone: false };
	}
	const { id, day, meal, item, kept } = read.data;

	return db.transaction(
		() => {
			if (findEntry(db, userId, id)) return;
			const to = { id, userId, day, meal, addedBy: 'person' } as const;
			if (item.kind === 'typed') return logItem(db, to, item);

			const find = (kept ? keptFinder : foodFinder)(db, userId);
			const food = find(item.source, item.foodId);
			if (!food) return { refused: "This food doesn't exist any more.", gone: true };
			logItem(db, to, { kind: 'food', amount: item.amount, food });
		},
		{ behavior: 'immediate' }
	) as Refusal | undefined;
}
