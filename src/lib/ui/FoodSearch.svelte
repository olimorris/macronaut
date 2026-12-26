<!--
	The search box and what it finds. Matches show as the person types. While the box is empty, it
	shows `children`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import { foodName } from './food-name.ts';
	import ListRow from './ListRow.svelte';
	import { latestOnly } from './latest.ts';
	import { post } from './log.svelte.ts';
	import OffSearch from './OffSearch.svelte';
	import { kcal } from './portion.ts';
	import TextField from './TextField.svelte';

	interface Props {
		onpick: (food: FoodResult) => void;
		query?: string;
		/** Leaves out what can't go into a recipe. */
		ingredientsOnly?: boolean;
		/** Shown beside the box. */
		beside?: Snippet;
		/** Shown in place of the matches, such as the panel for a picked one. */
		instead?: Snippet;
		children?: Snippet;
	}

	let {
		onpick,
		query = $bindable(''),
		ingredientsOnly = false,
		beside,
		instead,
		children
	}: Props = $props();

	let answer = $state<{ query: string; result: FoodResult[] | 'failed' } | null>(null);

	const search = latestOnly<FoodResult[]>(
		async (query, signal) => {
			const body = new FormData();
			body.append('q', query);
			if (ingredientsOnly) body.append('ingredients', 'yes');
			const reply = await post('search', body, signal);
			if (reply.type !== 'success') throw new Error('The search failed');
			return reply.data!.foods as FoodResult[];
		},
		(latest) => (answer = latest)
	);

	$effect(() => search(query));
</script>

<div class="bar">
	<TextField
		variant="search"
		label="Search foods"
		placeholder="Search foods"
		autocomplete="off"
		bind:value={query}
	/>
	{@render beside?.()}
</div>

{#if instead}
	{@render instead()}
{:else if !query.trim()}
	{@render children?.()}
{:else if answer}
	<div class="results" aria-label="Matching foods" role="region">
		{#if answer.result === 'failed'}
			<p role="alert">Search didn't work. Check your connection.</p>
		{:else if answer.result.length === 0}
			<p role="status">No foods match "{answer.query.trim()}".</p>
		{:else}
			{#each answer.result as food (`${food.source}-${food.id}`)}
				<ListRow
					title={foodName(food)}
					detail="{kcal(food.calories)} per 100 {food.per}"
					onclick={() => onpick(food)}
				/>
			{/each}
		{/if}
	</div>
	<!-- Keyed, so that other words start with nothing found and nothing asked. -->
	{#key query.trim()}
		<OffSearch
			words={query.trim()}
			credit={answer.result !== 'failed' && answer.result.some((food) => food.source === 'off')}
			{onpick}
		/>
	{/key}
{/if}

<style>
	.bar {
		display: flex;
		gap: var(--space-2);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
	}
</style>
