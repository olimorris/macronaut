/** Where a food goes when it's put back in a meal it was in. The server and the page both use this. */

/**
 * `before` is the meal's entry IDs, in order, from when the food was in it. It goes after the last of
 * those above it that's still there, whatever has been added, moved or removed since.
 */
export function placeBack(entries: { id: string }[], id: string, before: string[]): number {
	const above = before.slice(0, Math.max(before.indexOf(id), 0));
	return entries.findLastIndex((entry) => above.includes(entry.id)) + 1;
}
