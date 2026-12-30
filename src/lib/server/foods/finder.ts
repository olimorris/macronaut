/** Looking one food up in a set of sources. It imports no source, so that a source can use it. */
import type { Db } from '../db/index.ts';
import type { FoodSource, Portion, SourceFood } from './sources.ts';

export type FoodResult = SourceFood & { source: string; portions: Portion[] };

/**
 * The food with this ID in a source, as the person should see it. With `includeDeleted`, a food that
 * search no longer returns is found too, for whatever already has it.
 */
export function finder(
	db: Db,
	userId: number,
	sources: FoodSource[],
	{ includeDeleted = false }: { includeDeleted?: boolean } = {}
) {
	// A source that's read whole is only read once, however many of its foods are asked for.
	const read = new Map<string, Map<number, SourceFood>>();
	const readWithDeleted = new Map<string, Map<number, SourceFood>>();
	const byId = (foods: SourceFood[]) => new Map(foods.map((food) => [food.id, food]));

	return (sourceName: string, id: number): FoodResult | undefined => {
		const source = sources.find((source) => source.name === sourceName);
		if (!source) return;
		let food: SourceFood | undefined;
		if (source.food) food = source.food(db, id);
		else {
			let foods = read.get(sourceName);
			if (!foods) read.set(sourceName, (foods = byId(source.foods(db, userId))));
			food = foods.get(id);
		}
		if (!food && includeDeleted && source.foodsWithDeleted) {
			let rows = readWithDeleted.get(sourceName);
			if (!rows)
				readWithDeleted.set(sourceName, (rows = byId(source.foodsWithDeleted(db, userId))));
			food = rows.get(id);
		}
		if (!food) return;
		const portions = source
			.portions(db, [id])
			.map(({ name, multiplier }) => ({ name, multiplier }));
		return { source: sourceName, ...food, portions };
	};
}
