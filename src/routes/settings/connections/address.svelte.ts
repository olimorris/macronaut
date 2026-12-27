import { onMount } from 'svelte';

/** The address to set tools up with. Call it while a page is being made. */
export function installAddress(data: () => { origin?: string; askedAt: string }) {
	/** The address in the browser. The server can't always tell what it is behind a proxy. */
	let openAt = $state<string>();
	onMount(() => {
		openAt = location.origin;
	});
	return () => data().origin ?? openAt ?? data().askedAt;
}
