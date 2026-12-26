import { createSubscriber } from 'svelte/reactivity';

/** app.html sets `data-layout` on <html> when a folding phone's layout is in play. */
const subscribe = createSubscriber((update) => {
	const observer = new MutationObserver(update);
	observer.observe(document.documentElement, { attributeFilter: ['data-layout'] });
	return () => observer.disconnect();
});

/** True in any folding layout, for what CSS can't do. False on the server. */
export function folding() {
	subscribe();
	return typeof document !== 'undefined' && !!document.documentElement.dataset.layout;
}
