/** Storing entries that waited on someone's device. See `src/lib/offline/queue.ts`. */
import { z } from 'zod';
import { MEALS } from '../../ui/meals.ts';
import type { Db } from '../db/index.ts';
import { foodFinder, finderWithDeleted } from '../foods/search.ts';
import { isDay } from '../goals/days.ts';
import { itemsSchema, logItem } from '../meals/index.ts';
import { findEntry, putInPlace, updateEntry } from './entries.ts';

const entrySchema = z.object({
	id: z.guid(),
	day: z.string().refine(isDay),
	meal: z.enum(MEALS),
	item: itemsSchema.element,
	/** The food came from a saved meal, so it's logged even if its creator has deleted it. */
	kept: z.boolean(),
	/** Other meals it was sent under before it was moved on the device. Older versions leave it out. */
	movedFrom: z.array(z.enum(MEALS)).optional(),
	/** Its meal's entry IDs, in order, if a move there was undone. See `EntryChanges`. */
	order: z.array(z.string()).optional()
});

/** Shown to the person, with whether it's because the food is gone. */
export interface Refusal {
	refused: string;
	gone: boolean;
}

/**
 * Stores an entry as `/api/entries` was sent it, or says why it can't be. One that's already stored
 * is left as it is, before its food is looked up, because the food may have been deleted since. The
 * one change made to it is a move the device made while it couldn't tell whether the entry was here,
 * and only if the entry is still in a meal the device sent it to. Then a late repeat can't undo a
 * change from somewhere else.
 */
export function storeSentEntry(db: Db, userId: number, sent: unknown): Refusal | undefined {
	const read = entrySchema.safeParse(sent);
	if (!read.success) {
		return { refused: "Macronaut couldn't read this entry. Check its amount.", gone: false };
	}
	const { id, day, meal, item, kept, movedFrom, order } = read.data;

	return db.transaction(
		() => {
			const stored = findEntry(db, userId, id);
			if (stored) {
				if (movedFrom?.includes(stored.meal)) updateEntry(db, userId, id, { meal, order });
				return;
			}
			const to = { id, userId, day, meal, addedBy: 'person' } as const;
			const put = () => order && putInPlace(db, findEntry(db, userId, id)!, order);
			if (item.kind === 'typed') {
				logItem(db, to, item);
				put();
				return;
			}

			const find = (kept ? finderWithDeleted : foodFinder)(db, userId);
			const food = find(item.source, item.foodId);
			if (!food) return { refused: "This food doesn't exist any more.", gone: true };
			logItem(db, to, { kind: 'food', amount: item.amount, food });
			put();
		},
		{ behavior: 'immediate' }
	) as Refusal | undefined;
}
