/** Looks foods up by barcode, and keeps what Open Food Facts answers for everyone on the install. */
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { readBarcode, writtenForms } from '../../ui/barcode.ts';
import type { Db } from '../db/index.ts';
import { createdFoods, offFoods, offServings } from '../db/schema.ts';
import { foodFinder, type FoodResult } from '../foods/search.ts';
import { fetchMatches, fetchProduct, NoAnswer } from './client.ts';
import { readProduct, type Product } from './product.ts';

export { NoAnswer } from './client.ts';

/**
 * Asks Open Food Facts for a product, and gives null if it doesn't have one we can use. `per` is the
 * unit of a food that keeps the one it has.
 */
async function fetchFood(barcode: string, per?: 'g' | 'ml') {
	// It adds a missing leading zero itself, but keeps UPC-E barcodes as eight digits.
	const forms = writtenForms(barcode).filter((form) => form === barcode || form.length === 8);
	const answer = await fetchProduct(forms);
	return answer && readProduct(answer, per);
}

/** Returns the food's ID. One that's already there is updated in place, so its ID stays. */
function save(db: Db, barcode: string, { portions, ...product }: Product) {
	const values = { ...product, askedAlcoholCaffeine: true };
	return db.transaction((tx) => {
		const { id } = tx
			.insert(offFoods)
			.values({ ...values, barcode })
			// Someone else can have scanned it while this was waiting.
			.onConflictDoUpdate({ target: offFoods.barcode, set: values })
			.returning({ id: offFoods.id })
			.get();
		// Nothing points at a portion, so they can be replaced.
		tx.delete(offServings).where(eq(offServings.foodId, id)).run();
		for (const portion of portions) {
			tx.insert(offServings)
				.values({ foodId: id, ...portion })
				.run();
		}
		return id;
	});
}

/** What a food saved by an older version may never have been asked about. */
const needsAsking = (food: { brand: string | null; askedAlcoholCaffeine: boolean }) =>
	food.brand === null || !food.askedAlcoholCaffeine;

/**
 * Asks for what a food was saved without, because it was saved before Macronaut kept it: its brand,
 * or its alcohol and caffeine. Nothing else about it changes. The food is still good without them,
 * so no answer isn't a problem: the next scan asks again.
 */
async function fillIn(db: Db, { id, barcode, per }: typeof offFoods.$inferSelect) {
	try {
		const product = await fetchFood(barcode, per);
		if (!product) return;
		const { brand, alcohol, caffeine } = product;
		// Someone else can have refreshed it while this was waiting, so it only fills in what's missing.
		db.transaction((tx) => {
			tx.update(offFoods)
				.set({ brand })
				.where(and(eq(offFoods.id, id), isNull(offFoods.brand)))
				.run();
			tx.update(offFoods)
				.set({ alcohol, caffeine, askedAlcoholCaffeine: true })
				.where(and(eq(offFoods.id, id), eq(offFoods.askedAlcoholCaffeine, false)))
				.run();
		});
	} catch (error) {
		if (!(error instanceof NoAnswer)) throw error;
	}
}

/** A created food with this barcode: the person's own if there is one, and then the newest. */
function createdWith(db: Db, userId: number, barcode: string) {
	return db
		.select({ id: createdFoods.id })
		.from(createdFoods)
		.where(
			and(inArray(createdFoods.barcode, writtenForms(barcode)), isNull(createdFoods.deletedAt))
		)
		.orderBy(desc(sql`${createdFoods.createdBy} is ${userId}`), desc(createdFoods.id))
		.limit(1)
		.get();
}

/**
 * The food with a barcode from `readBarcode`, as the person should see it, or null if nobody has
 * it. Open Food Facts is only asked when the install doesn't have the food, or has never asked for
 * its brand, alcohol and caffeine. `offOnly` leaves out created foods, for someone who picked the
 * product from Open Food Facts' own list.
 *
 * Throws `NoAnswer` if the install doesn't have the food and Open Food Facts didn't answer.
 */
export async function lookUp(
	db: Db,
	userId: number,
	barcode: string,
	{ offOnly = false } = {}
): Promise<FoodResult | null> {
	const saved = db.select().from(offFoods).where(eq(offFoods.barcode, barcode)).get();
	if (saved) {
		if (needsAsking(saved)) await fillIn(db, saved);
		return foodFinder(db, userId)('off', saved.id) ?? null;
	}

	const created = offOnly ? undefined : createdWith(db, userId, barcode);
	if (created) return foodFinder(db, userId)('created', created.id) ?? null;

	const product = await fetchFood(barcode);
	if (!product) return null;
	return foodFinder(db, userId)('off', save(db, barcode, product)) ?? null;
}

/**
 * Updates a saved food and its portions from Open Food Facts, for everyone. People's fixes and
 * what's been logged aren't touched. Returns null, with nothing changed, if Open Food Facts doesn't
 * have it any more, and throws `NoAnswer` if it didn't answer.
 */
export async function refresh(db: Db, userId: number, id: number): Promise<FoodResult | null> {
	const saved = db.select().from(offFoods).where(eq(offFoods.id, id)).get();
	if (!saved) return null;
	const product = await fetchFood(saved.barcode);
	if (!product) return null;
	return foodFinder(db, userId)('off', save(db, saved.barcode, product)) ?? null;
}

/** A product in Open Food Facts' own search results. It isn't saved until it's picked. */
export interface Match {
	barcode: string;
	name: string;
	brand: string;
	per: 'g' | 'ml';
	calories: number | null;
}

/** Searches Open Food Facts by name. Throws `NoAnswer` if it didn't answer. */
export async function searchOpenFoodFacts(words: string): Promise<Match[]> {
	const matches = new Map<string, Match>();
	for (const raw of await fetchMatches(words)) {
		const product = readProduct(raw);
		// Without a valid barcode it couldn't be looked up when it's picked.
		const barcode = readBarcode(String(raw.code ?? ''));
		if (!product || !barcode || matches.has(barcode)) continue;
		const { name, brand, per, calories } = product;
		matches.set(barcode, { barcode, name, brand, per, calories });
	}
	return [...matches.values()];
}
