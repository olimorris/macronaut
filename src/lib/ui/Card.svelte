<!-- A raised box for things that belong together. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SvelteHTMLElements } from 'svelte/elements';

	type Props = SvelteHTMLElements['section'] & {
		/** A `ul` needs `li`s in it. */
		as?: 'div' | 'section' | 'ul';
		/** Tighter above and below, for `ListRow`s and `row` fields, which have their own space. */
		rows?: boolean;
		children: Snippet;
	};

	let { as = 'div', rows = false, class: extra, children, ...rest }: Props = $props();
</script>

<svelte:element this={as} {...rest} class={['card', { rows }, extra]}>
	{@render children()}
</svelte:element>

<style>
	.card {
		margin: 0;
		padding: var(--space-3-5) var(--space-4);
		border-radius: var(--radius-card);
		background: var(--color-card);
		box-shadow: var(--color-shadow);
		list-style: none;
	}

	.rows {
		padding: var(--space-1) var(--space-4);
	}

	/* Each `li` holds one row, which would otherwise be the last in it and lose its line. */
	ul.rows > :global(li:not(:last-child)) {
		border-bottom: 1px solid var(--color-line);
	}
</style>
