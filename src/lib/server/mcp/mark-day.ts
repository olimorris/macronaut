import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { todayFor } from '../goals/today.ts';
import { isMarkedComplete, setMarkedComplete } from '../log/complete.ts';
import { date, Refused } from './values.ts';

export const markInput = z.strictObject({
	complete: z.boolean().describe('True to mark the day complete, false to undo it'),
	date: date
		.optional()
		.describe("The day to mark, as YYYY-MM-DD. Leave it out for the person's today.")
});

export const markOutput = z.object({ date: z.string(), markedComplete: z.boolean() });

/** Marks a person's day complete, or undoes it. */
export function markDay(
	db: Db,
	userId: number,
	{ complete, date }: z.infer<typeof markInput>
): z.infer<typeof markOutput> {
	const { today } = todayFor(db, userId);
	const day = date ?? today;
	// Travelling west can leave a mark on what's now tomorrow, so that can still be undone.
	if (complete && day > today) {
		throw new Refused("A day after the person's today can't be marked complete.");
	}
	setMarkedComplete(db, userId, day, complete);
	return { date: day, markedComplete: isMarkedComplete(db, userId, day) };
}
