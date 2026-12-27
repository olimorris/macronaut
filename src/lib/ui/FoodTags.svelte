<!-- Under a food's name: who added it, whether it's an estimate, and how much it was. -->
<script lang="ts">
	import Tag from './Tag.svelte';

	interface Props {
		entry: { addedByAi: boolean; isEstimate: boolean };
		/** Such as "80 g". */
		amount?: string;
	}

	let { entry, amount = '' }: Props = $props();
</script>

{#if entry.addedByAi || entry.isEstimate || amount}
	<span class="about">
		{#if entry.addedByAi}<Tag icon="sparkle">Added by AI</Tag>{/if}
		{#if entry.isEstimate}<Tag>Estimate</Tag>{/if}
		{amount}
	</span>
{/if}

<style>
	.about {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		color: var(--color-quiet);
		font-size: var(--text-second);
	}
</style>
