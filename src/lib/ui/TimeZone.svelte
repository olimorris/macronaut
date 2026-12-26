<!--
	Tells the server the browser's time zone, which decides what "today" is. Put it on any page that
	depends on the day. When the server had a different zone, the page's data is loaded again.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { TIME_ZONE_COOKIE } from './time-zone.ts';

	let { known }: { known: string | null } = $props();

	onMount(() => {
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (!zone) return;
		// Written every time, because another device may have reported its own zone since.
		document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; SameSite=Lax`;
		if (zone !== known) invalidateAll();
	});
</script>
