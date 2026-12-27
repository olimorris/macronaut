<!-- The icons that only Scan has. As with `Icon.svelte`, what it's on needs a name. -->
<script lang="ts">
	let { name, size = 24 }: { name: 'torch' | 'keyboard'; size?: number } = $props();

	/** Drawn on a 24 x 24 grid. */
	const PATHS = {
		torch: 'M8 3h8v4l-2 3v11h-4V10L8 7V3ZM8 7h8',
		keyboard:
			'M5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5v-7A2.5 2.5 0 0 1 5.5 6ZM7 10v.01M11 10v.01M15 10v.01M8 14h8'
	};
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={PATHS[name]} />
</svg>

<style>
	svg {
		flex: none;
	}
</style>
