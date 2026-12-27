/**
 * The order of each meal as Today last showed it. A food can be deleted on its own screen, which only
 * knows about that food, and Undo has to put it back in its place.
 */
let meals: string[][] = [];

export function rememberOrder(shown: { entries: { id: string }[] }[]) {
	meals = shown.map(({ entries }) => entries.map(({ id }) => id));
}

/** The IDs in an entry's meal, in order. Undefined if Today hasn't shown it. */
export const orderAround = (id: string) => meals.find((ids) => ids.includes(id));
