import { and, desc, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { goals } from '../db/schema.ts';

/** Null means no target for that number. */
export type Targets = Pick<typeof goals.$inferSelect, 'calories' | 'protein' | 'carbs' | 'fat'>;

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

/**
 * Sets a person's targets from `today`. Earlier days keep theirs, and a second save on one day
 * replaces the first.
 */
export function setGoal(db: Db, userId: number, today: string, targets: Targets) {
	db.transaction(() => {
		// A later one can only be left from a time zone further east. It would take over tomorrow.
		db.delete(goals)
			.where(and(eq(goals.userId, userId), gt(goals.startsOn, today)))
			.run();
		db.insert(goals)
			.values({ userId, startsOn: today, ...targets })
			.onConflictDoUpdate({ target: [goals.userId, goals.startsOn], set: targets })
			.run();
	});
}
