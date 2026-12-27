/** How an AI shows it was given the matches for a name, and that none is what was eaten. See ADR 0030. */
import { createHmac, randomBytes } from 'node:crypto';
import type { findMatches } from './search-foods.ts';

/** New each time Macronaut starts. A code from before then only means the matches are given again. */
const SECRET = randomBytes(32);

/**
 * The code that's returned with these matches. Only this person, this name and these matches give
 * it, so nothing has to be remembered between requests, and it can't be made up or used elsewhere.
 */
export function noneFitCode(
	userId: number,
	name: string,
	{ foods, savedMeals }: ReturnType<typeof findMatches>
): string {
	const ids = [...foods, ...savedMeals].map(({ id }) => id).sort();
	return createHmac('sha256', SECRET)
		.update(JSON.stringify([userId, name.toLowerCase(), ids]))
		.digest('hex')
		.slice(0, 32);
}
