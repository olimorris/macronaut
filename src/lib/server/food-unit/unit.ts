import { eq } from 'drizzle-orm';
import type { FoodUnit } from '#lib/ui/food-unit.ts';
import type { Db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { countryFor } from '../foods/country.ts';

/**
 * What a person sees and types amounts of food in. It never changes how they're saved. Until they
 * pick one, it's ounces in the US and grams anywhere else.
 */
export function foodUnit(db: Db, userId: number): FoodUnit {
	const user = db
		.select({ foodUnit: users.foodUnit })
		.from(users)
		.where(eq(users.id, userId))
		.get();
	return user?.foodUnit ?? (countryFor(db, userId) === 'us' ? 'oz' : 'g');
}

export function setFoodUnit(db: Db, userId: number, value: FoodUnit) {
	db.update(users).set({ foodUnit: value }).where(eq(users.id, userId)).run();
}
