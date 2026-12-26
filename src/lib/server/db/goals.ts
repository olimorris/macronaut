import { and, desc, eq, lte } from 'drizzle-orm';
import type { Db } from '.';
import { goals } from './schema';

/** The goal for a day: the person's latest one starting on or before it. */
export function goalForDay(db: Db, userId: number, day: string) {
	return db
		.select()
		.from(goals)
		.where(and(eq(goals.userId, userId), lte(goals.startsOn, day)))
		.orderBy(desc(goals.startsOn))
		.limit(1)
		.get();
}
