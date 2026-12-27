<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		/** The button back, before the title. The title is smaller beside it, except on desktop. */
		back?: Snippet;
		/** What's at the end of the line. */
		actions?: Snippet;
	}

	let { title, back, actions }: Props = $props();
</script>

<header class={{ under: back }}>
	{@render back?.()}
	<h1>{title}</h1>
	{@render actions?.()}
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
	}

	/* The icon lines up with the page's edge, not the space around it that can be tapped. */
	header.under {
		margin-left: calc(-1 * var(--space-2));
	}

	h1 {
		flex: 1;
		font-weight: 700;
		font-size: var(--text-title);
		line-height: 1.2;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
	}

	.under h1 {
		font-size: var(--text-heading);
		letter-spacing: normal;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .under h1 {
			font-size: var(--text-title);
			letter-spacing: -0.01em;
		}
	}
</style>
