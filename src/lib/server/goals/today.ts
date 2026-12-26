import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';

/**
 * A person's today, as YYYY-MM-DD, and the time zone it's in. See
 * docs/adr/0010-log-entries-go-through-one-module-and-today-follows-the-persons-time-zone.md.
 *
 * `reported` is the time zone their browser says it's in, if there's a browser. It's saved, so that
 * callers without one get the same day. Without either, the day is UTC's.
 */
export function todayFor(db: Db, userId: number, reported?: string, now = new Date()) {
	const saved = db
		.select({ timeZone: users.timeZone })
		.from(users)
		.where(eq(users.id, userId))
		.get()?.timeZone;

	const valid = reported !== undefined && isTimeZone(reported) ? reported : undefined;
	if (valid && valid !== saved) {
		db.update(users).set({ timeZone: valid }).where(eq(users.id, userId)).run();
	}

	const timeZone = valid ?? saved ?? null;
	return { today: dayIn(timeZone ?? 'UTC', now), timeZone };
}

function isTimeZone(name: string) {
	try {
		new Intl.DateTimeFormat('en-GB', { timeZone: name });
		return true;
	} catch {
		return false;
	}
}

function dayIn(timeZone: string, now: Date) {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(now);
	const part = (type: string) => parts.find((p) => p.type === type)!.value;
	return `${part('year')}-${part('month')}-${part('day')}`;
}
