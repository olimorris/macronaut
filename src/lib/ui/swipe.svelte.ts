/**
 * Swiping a food to the left to delete it. The food slides over a Delete button, which can be tapped,
 * or the finger can carry on past it. Only for touch: a food's own screen can delete it too.
 *
 * `drag.svelte.ts` follows each touch on a food first, and hands it over once it has moved too far to
 * be a hold. So one touch is never both.
 */
import type { Attachment } from 'svelte/attachments';
import { ignoreRelease, type Stray } from './drag.svelte.ts';

interface Swiped {
	id: string;
	/** How far the food has slid, in pixels. Never above 0. */
	x: number;
	/** It follows the finger. Otherwise it glides to where it rests. */
	held: boolean;
	/** Letting go now would delete it. */
	past: boolean;
}

/** How wide the Delete button is when it's at rest, in pixels. `MealCard.svelte` draws it. */
const OPEN = 88;
/** How far a finger can move before its direction counts. */
const SLOP = 10;
/** How far to swipe for the button to stay, or back for it to go. */
const ENOUGH = 24;
/** How far to swipe to delete without the button, unless half the food is less. */
const MAX_DELETE_DISTANCE = 176;
/** Touches that start this close to a side of the screen are the phone's own, such as going back. */
const EDGE = 24;
/** As long as the glide takes in `MealCard.svelte`, in milliseconds. */
const GLIDE = 200;

export function createSwipe({ ondelete }: { ondelete: (id: string) => void }) {
	let drawn = $state.raw<Swiped | null>(null);
	/** The same as `drawn`. Svelte gives the old value of a state to what's being cleaned up. */
	let swiped: Swiped | null = null;
	function set(next: Swiped | null) {
		swiped = drawn = next;
	}
	/** Stops following the finger that's sliding a food. */
	let stop: (() => void) | undefined;
	let clearTimer: ReturnType<typeof setTimeout> | undefined;

	/** The button shows, and nothing is sliding it away. */
	const isOpen = () => swiped !== null && swiped.x < 0;

	function close() {
		stop?.();
		if (!swiped) return;
		set({ ...swiped, x: 0, held: false, past: false });
		clearTimeout(clearTimer);
		clearTimer = setTimeout(() => set(null), GLIDE);
	}

	function remove(id: string) {
		stop?.();
		clearTimeout(clearTimer);
		set(null);
		ondelete(id);
	}

	/** Follows a finger from where it went down. `event` is the move it has already made, if any. */
	function follow({
		id,
		row,
		target,
		start,
		event
	}: Omit<Stray, 'event'> & { event?: TouchEvent }) {
		stop?.();
		const from = swiped?.id === id ? swiped.x : 0;
		if (from === 0 && (start.x < EDGE || start.x > innerWidth - EDGE)) return;
		const deleteDistance = Math.min(MAX_DELETE_DISTANCE, row.offsetWidth / 2);
		/** The furthest left it has been, to tell when it's going back. */
		let furthest = from;
		let sliding = false;

		const gesture = new AbortController();
		const end = () => {
			gesture.abort();
			stop = undefined;
		};
		stop = end;

		function move(event: TouchEvent) {
			if (event.touches.length > 1) return close();
			const [finger] = event.touches;
			const [dx, dy] = [finger.clientX - start.x, finger.clientY - start.y];
			if (!sliding) {
				if (Math.hypot(dx, dy) <= SLOP) return;
				// The browser scrolls with the rest. There's nothing to the right of a closed food.
				if (Math.abs(dx) <= Math.abs(dy) || (from === 0 && dx > 0)) return from ? close() : end();
				sliding = true;
				clearTimeout(clearTimer);
			}
			// Or it could still start scrolling.
			if (event.cancelable) event.preventDefault();
			const x = Math.min(from + dx, 0);
			furthest = Math.min(furthest, x);
			if (x <= -deleteDistance && !swiped?.past) navigator.vibrate?.(10);
			set({ id, x, held: true, past: x <= -deleteDistance });
		}

		const options = { signal: gesture.signal, passive: false };
		target.addEventListener('touchmove', move, options);
		target.addEventListener(
			'touchend',
			(event) => {
				end();
				if (!sliding || !swiped) return;
				// Letting go mustn't also tap what's under the finger.
				if (event.cancelable) event.preventDefault();
				const { x } = swiped;
				if (x <= -deleteDistance) remove(id);
				else if (x - furthest > ENOUGH || x > -ENOUGH) close();
				else set({ id, x: -OPEN, held: false, past: false });
			},
			options
		);
		target.addEventListener('touchcancel', close, options);
		if (event) move(event);
	}

	return {
		/** Where a food has slid to. Undefined for one that hasn't. */
		at: (id: string) => (drawn?.id === id ? drawn : undefined),
		follow,
		close,
		remove,

		/** For the Delete button, which is only there while its food has slid. */
		button: ((button) => {
			const id = swiped?.id;
			const row = button.parentElement!;
			const own = new AbortController();
			button.addEventListener(
				'touchstart',
				(event) => {
					if (event.touches.length > 1 || !id) return;
					const [{ clientX: x, clientY: y }] = event.touches;
					follow({ id, row, target: event.target as HTMLElement, start: { x, y } });
				},
				{ signal: own.signal, passive: true }
			);
			return () => {
				own.abort();
				// The food has gone some other way, such as its meal being folded.
				if (swiped?.id !== id) return;
				stop?.();
				set(null);
			};
		}) satisfies Attachment<HTMLElement>,

		/** For an element that's there as long as the foods are. A tap anywhere closes an open one. */
		surface: (() => {
			const own = new AbortController();
			addEventListener(
				'touchstart',
				(event) => {
					const target = event.target as HTMLElement;
					if (!isOpen() || event.touches.length > 1 || target.closest('[data-delete]')) return;
					const { id } = swiped!;
					// It only closes, and doesn't tap what it's on as well.
					if (target.closest<HTMLElement>('[data-swipe]')?.dataset.swipe !== id) {
						ignoreRelease(target);
						close();
						return;
					}
					// On the food itself, it may be going to slide it.
					const before = swiped;
					ignoreRelease(target, () => {
						if (swiped === before) close();
					});
				},
				{ signal: own.signal, passive: true, capture: true }
			);
			return () => {
				own.abort();
				stop?.();
				clearTimeout(clearTimer);
			};
		}) satisfies Attachment<HTMLElement>
	};
}
