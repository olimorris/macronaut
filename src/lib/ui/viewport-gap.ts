/**
 * A workaround for an iOS fault. After the installed app is turned on its side, or comes back into
 * view, iOS can keep the upright status bar's room: the page is that much shorter than the screen,
 * with an empty band across the top. A reload doesn't fix it, but a brief change to the viewport
 * tag makes iOS work the space out again.
 *
 * https://bugs.webkit.org/show_bug.cgi?id=313800 (comments 4 to 7)
 *
 * Delete this file, its use in `+layout.svelte` and `data-layout-held` in `app.html` once a
 * version of iOS with that bug fixed is on the phones in use, and turning an open folding phone
 * there leaves no band without it.
 */

/** A check any sooner after a turn mostly misses the fault. */
const WAIT = 1000;

/** How long the page is given to get its size and safe areas back after a nudge. */
const SETTLE = 500;

/** Inputs that bring up no keyboard. */
const NOT_TYPED = ['button', 'checkbox', 'color', 'file', 'radio', 'range', 'reset', 'submit'];

function installed() {
	return (
		(navigator as { standalone?: boolean }).standalone === true ||
		matchMedia('(display-mode: standalone)').matches
	);
}

/** True with the on-screen keyboard open, which makes the page shorter by itself. */
function typing() {
	const field = document.activeElement as (HTMLInputElement & HTMLElement) | null;
	if (!field) return false;
	if (field.isContentEditable || field.matches('textarea')) return true;
	return field.matches('input') && !NOT_TYPED.includes(field.type);
}

function zoomed() {
	return Math.abs((visualViewport?.scale ?? 1) - 1) > 0.01;
}

/** How much taller the screen is than the page. */
function shortfall() {
	const probe = document.createElement('div');
	probe.style.cssText =
		'position:fixed;visibility:hidden;pointer-events:none;width:0;height:100lvh';
	document.documentElement.append(probe);
	const tall = probe.getBoundingClientRect().height;
	probe.remove();
	return tall - innerHeight;
}

/** Notes how far the page and everything in it is scrolled, and returns how to put it back. */
function keepScroll() {
	const page = { left: scrollX, top: scrollY };
	const scrolled = [...document.querySelectorAll('*')]
		.filter((element) => element.scrollTop || element.scrollLeft)
		.map((element) => ({ element, left: element.scrollLeft, top: element.scrollTop }));

	return () => {
		for (const { element, left, top } of scrolled) {
			element.scrollLeft = left;
			element.scrollTop = top;
		}
		// The fault can leave the page above its own top.
		scrollTo({ left: page.left, top: Math.max(0, page.top), behavior: 'instant' });
	};
}

/**
 * Closes the gap after each turn and each return to the app. Only in the installed app on its
 * side, where the fault is. Returns how to stop.
 */
export function watchViewportGap() {
	const landscape = matchMedia('(orientation: landscape)');
	let timer: ReturnType<typeof setTimeout> | undefined;
	let nudging = false;

	function nudge() {
		if (nudging || document.visibilityState !== 'visible') return;
		if (!installed() || !landscape.matches || typing() || zoomed()) return;
		if (shortfall() <= 1) return;

		const tag = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
		const original = tag?.content;
		if (!tag || !original?.includes('viewport-fit=cover')) return;

		nudging = true;
		const restoreScroll = keepScroll();
		let touched = false;
		const touch = () => (touched = true);
		addEventListener('touchstart', touch, { passive: true });
		// The safe areas can read 0 meanwhile, so app.html keeps the layout it has.
		document.documentElement.dataset.layoutHeld = '';
		tag.content = original.replace('viewport-fit=cover', 'viewport-fit=contain');

		requestAnimationFrame(() =>
			requestAnimationFrame(() => {
				tag.content = original;
				setTimeout(() => {
					delete document.documentElement.dataset.layoutHeld;
					// Has app.html choose again, in case the phone was folded or turned meanwhile.
					dispatchEvent(new Event('resize'));
					removeEventListener('touchstart', touch);
					// Scrolling by hand since then counts for more.
					if (!touched) restoreScroll();
					nudging = false;
				}, SETTLE);
			})
		);
	}

	/** One check for each turn or return, however many events it brings. */
	function later() {
		clearTimeout(timer);
		timer = setTimeout(nudge, WAIT);
	}

	function returned() {
		if (document.visibilityState === 'visible') later();
	}

	landscape.addEventListener('change', later);
	addEventListener('orientationchange', later);
	document.addEventListener('visibilitychange', returned);

	return () => {
		clearTimeout(timer);
		landscape.removeEventListener('change', later);
		removeEventListener('orientationchange', later);
		document.removeEventListener('visibilitychange', returned);
	};
}
