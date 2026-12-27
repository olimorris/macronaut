/** Deleting a saved meal so that the page can put it back. See ADR 0041. */
import type { Db } from '../db/index.ts';
import { undoTokens } from '../undo.ts';
import { restoreMeal, takeMeal, type MealRows } from './index.ts';

const tokens = undoTokens<MealRows>();

/** Deletes a meal. Returns what puts it back, or undefined if the person has no such meal. */
export function deleteMealWithUndo(db: Db, userId: number, id: number): string | undefined {
	const meal = takeMeal(db, userId, id);
	return meal && tokens.make(meal);
}

/** Puts a deleted meal back. Returns false if this isn't a token the person was given. */
export function undoDelete(db: Db, userId: number, token: string): boolean {
	const meal = tokens.read(token, userId);
	if (!meal) return false;
	restoreMeal(db, meal);
	return true;
}
