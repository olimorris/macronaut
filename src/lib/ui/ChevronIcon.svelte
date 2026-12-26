<script lang="ts">
	let { direction }: { direction: 'left' | 'right' } = $props();
</script>

<svg
	width="18"
	height="18"
	viewBox="0 0 18 18"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	aria-hidden="true"
>
	<path d={direction === 'left' ? 'M11 4 6 9l5 5' : 'm7 4 5 5-5 5'} />
</svg>
