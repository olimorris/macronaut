<script lang="ts">
	import type { PageRouteId } from '$app/types';
	import Button from '#lib/ui/Button.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { kcal } from '#lib/ui/portion.ts';

	let { data } = $props();

	let lists = $derived([
		{
			id: 'created',
			title: 'Created by you',
			foods: data.created,
			empty: 'Foods you create will show here. Everyone on this install can log them.'
		},
		{
			id: 'fixed',
			title: 'Fixed by you',
			foods: data.fixed,
			empty: 'Open Food Facts foods you fix will show here. Only you see your fixes.'
		}
	]);
</script>

<svelte:head>
	<title>Foods - Macronaut</title>
</svelte:head>

<PageHeader title="Foods">
	{#snippet actions()}
		<Button href="/foods/new">Create a food</Button>
	{/snippet}
</PageHeader>

{#each lists as list (list.id)}
	<section aria-labelledby={list.id}>
		<h2 id={list.id}>{list.title}</h2>
		{#if list.foods.length === 0}
			<p>{list.empty}</p>
		{:else}
			<div>
				{#each list.foods as food (`${food.source}-${food.id}`)}
					<ListRow title={foodName(food)} detail="{kcal(food.calories)} per 100 {food.per}">
						{#snippet end()}
							<Button
								variant="outlined"
								href={`/foods/${food.source}/${food.id}` as PageRouteId}
								aria-label="Edit {foodName(food)}"
							>
								Edit
							</Button>
						{/snippet}
					</ListRow>
				{/each}
			</div>
		{/if}
	</section>
{/each}

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-width: 32rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}
</style>
