<!--
	A food's name, with a sparkle beside it when AI added it, then whether it's an estimate and how much
	it was.
-->
<script lang="ts">
	import Icon from './Icon.svelte';
	import Tag from './Tag.svelte';

	interface Props {
		entry: { name: string | null; addedByAi: boolean; isEstimate: boolean };
		/** Such as "80 g". */
		amount?: string;
		/** Keeps what's about the food beside its name when there's room, as in a table. */
		inline?: boolean;
	}

	let { entry, amount = '', inline = false }: Props = $props();
</script>

<span class={['about', { inline }]}>
	<span class="title">
		<span class="name">{entry.name ?? 'Typed-in calories'}</span>
		{#if entry.addedByAi}
			<span class="ai" title="Added by AI">
				<Icon name="sparkle" size={16} />
				<span class="visually-hidden">Added by AI</span>
			</span>
		{/if}
	</span>
	{#if entry.isEstimate || amount}
		<span class="details">
			{#if entry.isEstimate}<Tag>Estimate</Tag>{/if}
			{amount}
		</span>
	{/if}
</span>

<style>
	.about {
		display: flex;
		flex-direction: column;
		min-width: 0;
		/* The table lines it up at the start, where it would otherwise be as wide as the name. */
		max-width: 100%;
	}

	.inline {
		flex-flow: row wrap;
		align-items: center;
		column-gap: var(--space-1-5);
	}

	/* The sparkle is outside the name, so that shortening the name never cuts it off. */
	.title {
		display: flex;
		align-items: flex-start;
		gap: var(--space-1);
		min-width: 0;
	}

	.name {
		min-width: 0;
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* As tall as a line of the name, so it makes no row taller. */
	.ai {
		position: relative;
		display: flex;
		flex: none;
		align-items: center;
		height: 1lh;
		color: var(--color-quiet);
	}

	.details {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		color: var(--color-quiet);
		font-size: var(--text-second);
	}
</style>
