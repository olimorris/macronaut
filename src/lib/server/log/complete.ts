/**
 * The one place that reads and writes which days a person has marked complete. Like the log entries,
 * it knows nothing about pages or requests. A mark changes nothing about the day's entries. See
 * docs/adr/0027-a-complete-day-is-only-a-mark-and-every-caller-sets-it-through-one-function.md.
 */
import { and, between, eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { completeDays } from '../db/schema.ts';

/** Says whether a person's day is complete. Saying the same thing twice is harmless. */
export function setMarkedComplete(db: Db, userId: number, day: string, complete: boolean) {
	if (complete) db.insert(completeDays).values({ userId, day }).onConflictDoNothing().run();
	else db.delete(completeDays).where(owned(userId, day)).run();
}

export const isMarkedComplete = (db: Db, userId: number, day: string): boolean =>
	db.select().from(completeDays).where(owned(userId, day)).get() !== undefined;

/** The days a person has marked complete from one to another, both included. */
export const markedCompleteBetween = (
	db: Db,
	userId: number,
	from: string,
	to: string
): Set<string> =>
	new Set(
		db
			.select({ day: completeDays.day })
			.from(completeDays)
			.where(and(eq(completeDays.userId, userId), between(completeDays.day, from, to)))
			.all()
			.map(({ day }) => day)
	);

const owned = (userId: number, day: string) =>
	and(eq(completeDays.userId, userId), eq(completeDays.day, day));
