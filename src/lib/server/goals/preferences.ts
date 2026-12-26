import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type MainNumber = (typeof users.$inferSelect)['mainNumber'];

export function mainNumber(db: Db, userId: number): MainNumber {
	const user = db
		.select({ mainNumber: users.mainNumber })
		.from(users)
		.where(eq(users.id, userId))
		.get();
	return user?.mainNumber ?? 'left';
}

export function setMainNumber(db: Db, userId: number, value: MainNumber) {
	db.update(users).set({ mainNumber: value }).where(eq(users.id, userId)).run();
}
