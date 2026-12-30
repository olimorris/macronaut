/** A day with the moves made on this page, ahead of the server. */
import type { ShownDay } from '#lib/offline/waiting.ts';
import { placeBack } from './meal-order.ts';
import type { Meal } from './meals.ts';
import { total } from './nutrition.ts';

export interface Moved {
	id: string;
	to: Meal;
	/** Set for an undo: the meal's entry IDs, in order, from when it was there. */
	orderToRestore?: string[];
	/** When the server answered. Days loaded after this have the move already. */
	settledAt?: number;
}

/**
 * Puts each food where the server will: at the end of its new meal, or back in its place if a move was
 * undone. What's still waiting on the device stays last, because the server gets it later. A day's
 * totals don't change.
 */
export function withMoves(data: ShownDay, moves: Moved[], loadedAt: number): ShownDay {
	let { meals } = data;

	for (const { id, to, orderToRestore, settledAt } of moves) {
		if (settledAt !== undefined && settledAt <= loadedAt) continue;
		const from = meals.find((meal) => meal.entries.some((entry) => entry.id === id));
		if (!from || from.meal === to) continue;
		const moved = from.entries.find((entry) => entry.id === id)!;

		meals = meals.map((meal) => {
			if (meal.meal !== from.meal && meal.meal !== to) return meal;
			let entries = meal.entries.filter((entry) => entry !== moved);
			if (meal.meal === to) {
				const waiting = entries.findIndex((entry) => entry.waiting);
				const end = waiting < 0 ? entries.length : waiting;
				entries = entries.toSpliced(
					orderToRestore ? placeBack(entries, id, orderToRestore) : end,
					0,
					moved
				);
			}
			return { ...meal, entries, calories: total(entries, 'calories') };
		});
	}
	return meals === data.meals ? data : { ...data, meals };
}
