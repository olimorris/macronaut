/**
 * The one place that reads and writes weights. It knows nothing about pages or requests: callers
 * say whose weights. Everything here is limited to that person, so someone else's weight ID finds
 * nothing.
 */
import { and, between, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { weights } from '../db/schema.ts';

export type Weight = typeof weights.$inferSelect;

export interface WeightChanges {
	/** Left out when no new weight was given, so that the saved one stays exact. */
	kg?: number;
	day: string;
	time: string;
}

/** Saves a weight. The day and time are the person's own, where they were. */
export function addWeight(
	db: Db,
	{ userId, kg, day, time, source }: Pick<Weight, 'userId' | 'kg' | 'day' | 'time' | 'source'>
): Weight {
	return db.insert(weights).values({ userId, kg, day, time, source }).returning().get();
}

/** Saves a weight that a device sent. If one with this ID is there already, it's left as it is. */
export function addReading(
	db: Db,
	{ id, userId, kg, day, time }: Pick<Weight, 'id' | 'userId' | 'kg' | 'day' | 'time'>
) {
	db.insert(weights)
		.values({ id, userId, kg, day, time, source: 'device' })
		.onConflictDoNothing({ target: weights.id })
		.run();
}

/** Every weight a person has, newest first. */
export const allWeights = (db: Db, userId: number): Weight[] => newestFirst(db, userId).all();

export const latestWeight = (db: Db, userId: number): Weight | undefined =>
	newestFirst(db, userId).limit(1).get();

/** The weights from one day to another, both included, newest first. */
export const weightsBetween = (db: Db, userId: number, from: string, to: string): Weight[] =>
	newestFirst(db, userId, between(weights.day, from, to)).all();

/** One weight for each day that has any, its latest. Takes them newest first, and gives oldest first. */
export function latestOfEachDay<T extends { day: string }>(newestFirst: T[]): T[] {
	return newestFirst.filter(({ day }, index) => day !== newestFirst[index - 1]?.day).reverse();
}

export function findWeight(db: Db, userId: number, id: string): Weight | undefined {
	return db.select().from(weights).where(owned(userId, id)).get();
}

/** Corrects a weight. Where it came from stays. Returns false if the person has no such weight. */
export function updateWeight(
	db: Db,
	userId: number,
	id: string,
	{ kg, day, time }: WeightChanges
): boolean {
	return db.update(weights).set({ kg, day, time }).where(owned(userId, id)).run().changes > 0;
}

/** Returns false if the person has no such weight. */
export function removeWeight(db: Db, userId: number, id: string): boolean {
	return db.delete(weights).where(owned(userId, id)).run().changes > 0;
}

/** Puts back a deleted weight exactly as it was. If one with its ID is there, that's left as it is. */
export function restoreWeight(db: Db, weight: Weight) {
	db.insert(weights).values(weight).onConflictDoNothing({ target: weights.id }).run();
}

const newestFirst = (db: Db, userId: number, within?: SQL) =>
	db
		.select()
		.from(weights)
		.where(and(eq(weights.userId, userId), within))
		// Two can have the same minute. Then the one added last is the newest.
		// A restored one keeps when it was added, but gets a new rowid.
		.orderBy(desc(weights.day), desc(weights.time), desc(weights.createdAt), sql`rowid desc`);

const owned = (userId: number, id: string) => and(eq(weights.userId, userId), eq(weights.id, id));
