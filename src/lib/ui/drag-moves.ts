/** A day with the moves made on this page, ahead of the server. */
import type { ShownDay } from '#lib/offline/waiting.ts';
import type { Meal } from './meals.ts';
import { total } from './nutrition.ts';

export interface Moved {
	id: string;
	to: Meal;
	/** When the server answered. Days loaded after this have the move already. */
	settledAt?: number;
}

/**
 * `order` is the day's entry IDs as they were added, which is how each meal lists them. Only the
 * meals change: a day's totals stay the same.
 */
export function withMoves(
	data: ShownDay,
	moves: Moved[],
	loadedAt: number,
	order: string[]
): ShownDay {
	let { meals } = data;
	const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);

	for (const { id, to, settledAt } of moves) {
		if (settledAt !== undefined && settledAt <= loadedAt) continue;
		const from = meals.find((meal) => meal.entries.some((entry) => entry.id === id));
		if (!from || from.meal === to) continue;
		const moved = from.entries.find((entry) => entry.id === id)!;

		meals = meals.map((meal) => {
			if (meal.meal !== from.meal && meal.meal !== to) return meal;
			const entries =
				meal.meal === to
					? [...meal.entries, moved].sort((a, b) => place(a.id) - place(b.id))
					: meal.entries.filter((entry) => entry !== moved);
			return { ...meal, entries, calories: total(entries, 'calories') };
		});
	}
	return meals === data.meals ? data : { ...data, meals };
}
