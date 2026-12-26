import { eq } from 'drizzle-orm';
import type { WeightUnit } from '#lib/ui/weight.ts';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';

/** What a person sees and types weights in. It never changes how they're saved. */
export function weightUnit(db: Db, userId: number): WeightUnit {
	const user = db
		.select({ weightUnit: users.weightUnit })
		.from(users)
		.where(eq(users.id, userId))
		.get();
	return user?.weightUnit ?? 'kg';
}

export function setWeightUnit(db: Db, userId: number, value: WeightUnit) {
	db.update(users).set({ weightUnit: value }).where(eq(users.id, userId)).run();
}
