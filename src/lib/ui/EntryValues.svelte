<!-- What a food in the log had in it, as a card of rows. `row` draws each value. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Card from './Card.svelte';
	import { LABEL_VALUES } from './label-values.ts';

	interface Props {
		/** Said above the card. */
		hint?: string;
		row: Snippet<[value: (typeof LABEL_VALUES)[number]]>;
	}

	let { hint, row }: Props = $props();
</script>

<div class="values">
	{#if hint}<p>{hint}</p>{/if}
	<Card as="ul" rows>
		{#each LABEL_VALUES as value (value.nutrient)}
			<li class={{ part: value.part }}>{@render row(value)}</li>
		{/each}
	</Card>
</div>

<style>
	.values {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	/* It's part of the value above it. */
	.part :global(:is(label, dt)) {
		padding-left: var(--space-3-5);
		font-weight: 400;
	}
</style>
