<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, actions }: { title: string; actions?: Snippet } = $props();
</script>

<header>
	<h1>{title}</h1>
	{@render actions?.()}
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		min-height: var(--tap);
	}

	h1 {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: var(--text-title);
		letter-spacing: -0.02em;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) h1 {
			font-size: var(--text-title-wide);
		}
	}
</style>
