<script lang="ts">
	let { size, path }: { size: number; path: string } = $props();
</script>

<!-- Black on white in both themes, because some scanners can't read the reverse. -->
<svg
	viewBox="0 0 {size} {size}"
	shape-rendering="crispEdges"
	role="img"
	aria-label="QR code holding the key below"
>
	<rect width={size} height={size} fill="white" />
	<path d={path} fill="black" />
</svg>

<style>
	svg {
		align-self: center;
		width: 100%;
		max-width: 15rem;
		border-radius: var(--radius-tile);
	}
</style>
