/**
 * Dragging a food onto a meal. A mouse drags it straight away. A finger or pen has to hold it
 * first, so that swiping still scrolls and a tap still opens it. Meals are marked `data-meal`.
 *
 * The browser's own drag and drop isn't used: it doesn't work with touch on every phone.
 */
import type { Attachment } from 'svelte/attachments';
import { isMeal, type Meal } from './meals.ts';

export interface Food {
	id: string;
	what: string;
	from: Meal;
}

/** A finger that moved before it had held a food for long enough to drag it. */
export interface Stray {
	id: string;
	row: HTMLElement;
	target: HTMLElement;
	start: { x: number; y: number };
	/** The move that took it too far. */
	event: TouchEvent;
}

interface Carried extends Food {
	/** Where its top left corner is on the screen, and how wide it was in its meal. */
	x: number;
	y: number;
	width: number;
	/** The meal it would move to. Null over its own meal, or outside every meal. */
	over: Meal | null;
}

interface Options {
	ondrop: (food: Food, to: Meal) => void;
	/** Asked as it's picked up, because the connection can come and go while it's on screen. */
	canMove: (food: Food) => boolean;
	/** Someone tried to drag one that can't be. */
	onrefuse: () => void;
}

/** How long a finger holds still to pick something up, in milliseconds. */
const HOLD = 350;
/** How far a finger can stray while holding, and a mouse before it's a drag, in pixels. */
const HOLD_SLOP = 10;
const MOUSE_SLOP = 5;
/** How close to an edge starts scrolling, and the most it scrolls each frame, in pixels. */
const EDGE = 80;
const SPEED = 16;
/** The widest a carried food is, which `Day.svelte` also needs. */
export const CARRIED_WIDTH = 420;

export function createDrag({ ondrop, canMove, onrefuse }: Options) {
	let carried = $state.raw<Carried | null>(null);
	/** Stops the gesture that's under way, whether or not it has become a drag. */
	let stop: (() => void) | undefined;

	/** Follows one press on a food, from the moment it goes down. */
	function follow(
		food: Food,
		row: HTMLElement,
		start: { x: number; y: number },
		/** What a finger is on, if it's one. It hears of the rest, even after it leaves the page. */
		target?: HTMLElement,
		onstray?: (stray: Stray) => void
	) {
		const touch = target !== undefined;
		stop?.();
		const gesture = new AbortController();
		let { x, y } = start;
		let frame = 0;
		/** Set once it has left where it started, so that a hold near an edge doesn't scroll. */
		let strayed = false;
		/** Where on the food it was pressed, and how wide the food is. */
		let grip = { x: 0, y: 0, width: 0 };

		function look() {
			const meal = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-meal]')
				?.dataset.meal;
			carried = {
				...food,
				...{ x: x - grip.x, y: y - grip.y, width: grip.width },
				over: isMeal(meal) && meal !== food.from ? meal : null
			};
		}

		function scroll() {
			if (strayed) scrollNearEdge(row, y);
			look();
			frame = requestAnimationFrame(scroll);
		}

		function pickUp() {
			getSelection()?.removeAllRanges();
			if (!canMove(food)) {
				end();
				// Letting go would open the food.
				if (touch) ignoreRelease(target);
				else addEventListener('pointerup', swallowClick, { once: true });
				onrefuse();
				return;
			}
			const { left, top, width } = row.getBoundingClientRect();
			grip = { x: Math.min(start.x - left, CARRIED_WIDTH - 40), y: start.y - top, width };
			if (touch) navigator.vibrate?.(10);
			look();
			frame = requestAnimationFrame(scroll);
		}

		const timer = touch ? setTimeout(pickUp, HOLD) : undefined;

		function end() {
			clearTimeout(timer);
			cancelAnimationFrame(frame);
			gesture.abort();
			carried = null;
			stop = undefined;
		}
		stop = end;

		function move(to: { x: number; y: number }, event: Event) {
			({ x, y } = to);
			const distance = Math.hypot(x - start.x, y - start.y);
			if (carried) {
				event.preventDefault();
				strayed ||= distance > HOLD_SLOP;
				look();
			} else if (touch) {
				// It's a swipe, which can't become a drag any more.
				if (distance > HOLD_SLOP) {
					end();
					onstray?.({ id: food.id, row, target, start, event: event as TouchEvent });
				}
			} else if (distance > MOUSE_SLOP) {
				strayed = true;
				pickUp();
			}
		}

		function drop() {
			if (!carried) return end();
			look();
			const { over } = carried;
			end();
			swallowClick();
			if (over) ondrop(food, over);
		}

		const options = { signal: gesture.signal, passive: false };

		if (touch) {
			const on = <K extends 'touchmove' | 'touchend' | 'touchcancel'>(
				type: K,
				listener: (event: TouchEvent) => void
			) => target.addEventListener(type, listener, options);
			on('touchmove', (event) => {
				if (event.touches.length > 1) return end();
				const [finger] = event.touches;
				move({ x: finger.clientX, y: finger.clientY }, event);
			});
			on('touchend', (event) => {
				// Without this, letting go of a held food would also tap it.
				if (carried) event.preventDefault();
				drop();
			});
			on('touchcancel', end);
		} else {
			addEventListener(
				'pointermove',
				(event) => {
					// The button came up somewhere that didn't say so.
					if (event.buttons === 0) return end();
					move({ x: event.clientX, y: event.clientY }, event);
				},
				options
			);
			addEventListener('pointerup', drop, options);
			addEventListener('pointercancel', end, options);
			addEventListener(
				'keydown',
				(event) => {
					if (event.key !== 'Escape' || !carried) return;
					end();
					// The button is still down, and letting go would open the food.
					addEventListener('pointerup', swallowClick, { once: true });
				},
				options
			);
		}
	}

	return {
		get current() {
			return carried;
		},

		/** For the food's row. `onstray` gets a touch that turns out to be a swipe. */
		food(food: Food, onstray?: (stray: Stray) => void): Attachment<HTMLElement> {
			return (row) => {
				const own = new AbortController();
				const options = { signal: own.signal, passive: false };
				row.dataset.draggable = '';
				// The browser's own link dragging would take over.
				const links = row.matches('a') ? [row] : [...row.querySelectorAll('a')];
				for (const link of links) link.draggable = false;

				row.addEventListener('dragstart', (event) => event.preventDefault(), options);
				row.addEventListener(
					'pointerdown',
					(event) => {
						if (event.pointerType !== 'mouse' || event.button !== 0) return;
						if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
						follow(food, row, { x: event.clientX, y: event.clientY });
					},
					options
				);
				row.addEventListener(
					'touchstart',
					(event) => {
						if (event.touches.length > 1) return stop?.();
						const [finger] = event.touches;
						const at = { x: finger.clientX, y: finger.clientY };
						follow(food, row, at, event.target as HTMLElement, onstray);
					},
					{ signal: own.signal, passive: true }
				);
				// A long press would otherwise open the link's menu.
				row.addEventListener(
					'contextmenu',
					(event) => {
						if ((event as PointerEvent).pointerType !== 'mouse') event.preventDefault();
					},
					options
				);

				return () => {
					own.abort();
					delete row.dataset.draggable;
				};
			};
		},

		/**
		 * For an element that's there as long as the foods are. Chrome and Safari only let a touch's
		 * scrolling be stopped if something was already listening when the finger went down. It listens
		 * on the window, because Chrome overlooks an element with `display: contents`.
		 */
		surface: (() => {
			const own = new AbortController();
			addEventListener(
				'touchmove',
				(event) => {
					if (carried) event.preventDefault();
				},
				{ signal: own.signal, passive: false }
			);
			return () => {
				own.abort();
				stop?.();
			};
		}) satisfies Attachment<HTMLElement>
	};
}

/** Lets a finger go without tapping what it's on. `then` is called once it has. */
export function ignoreRelease(target: HTMLElement, then?: () => void) {
	const until = new AbortController();
	const { signal } = until;
	const release = (event: Event) => {
		if (event.cancelable) event.preventDefault();
		until.abort();
		then?.();
	};
	for (const type of ['touchend', 'touchcancel']) {
		target.addEventListener(type, release, { signal, passive: false });
	}
}

/** Letting go after a drag can click what's under the pointer. */
function swallowClick() {
	const swallow = (event: Event) => {
		event.preventDefault();
		event.stopPropagation();
	};
	addEventListener('click', swallow, { capture: true });
	// The click, if there is one, comes before this runs.
	setTimeout(() => removeEventListener('click', swallow, { capture: true }));
}

/** Scrolls the meals if they scroll by themselves, and otherwise the page. */
function scrollNearEdge(row: HTMLElement, y: number) {
	const meals = row.closest<HTMLElement>('.meals');
	const own = meals && /auto|scroll/.test(getComputedStyle(meals).overflowY) ? meals : null;
	const bounds = own?.getBoundingClientRect();
	const top = Math.max(bounds?.top ?? 0, 0);
	// The bottom bar covers the foot of the page.
	const bar = own ? 0 : (document.querySelector<HTMLElement>('.bottom-bar')?.offsetHeight ?? 0);
	const bottom = Math.min(bounds?.bottom ?? innerHeight, innerHeight) - bar;

	let depth = 0;
	if (y < top + EDGE) depth = y - (top + EDGE);
	else if (y > bottom - EDGE) depth = y - (bottom - EDGE);
	if (depth === 0) return;
	const by = Math.sign(depth) * Math.ceil(Math.min(Math.abs(depth) / EDGE, 1) * SPEED);
	(own ?? window).scrollBy({ top: by, behavior: 'instant' });
}
