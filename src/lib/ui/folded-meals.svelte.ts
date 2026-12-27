/** Which meals are folded away, on this device and for every day. They start open. */
import { isMeal, type Meal } from './meals.ts';

const KEY = 'folded-meals';

const state = $state<{ folded: Meal[] }>({ folded: [] });

/** Call this once the page is in the browser. The server can't know, so it draws them open. */
export function readFolded() {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		state.folded = Array.isArray(saved) ? saved.filter(isMeal) : [];
	} catch {
		// Storage is blocked, so what's folded lasts until the page is closed.
	}
}

export const isFolded = (meal: Meal) => state.folded.includes(meal);

export function toggleFolded(meal: Meal) {
	state.folded = isFolded(meal)
		? state.folded.filter((one) => one !== meal)
		: [...state.folded, meal];
	try {
		localStorage.setItem(KEY, JSON.stringify(state.folded));
	} catch {
		// As above.
	}
}
