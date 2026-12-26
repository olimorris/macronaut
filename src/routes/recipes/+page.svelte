<script lang="ts">
	import type { PageRouteId } from '$app/types';
	import type { Recipe } from '#lib/server/recipes/index.ts';
	import Button from '#lib/ui/Button.svelte';
	import { fine } from '#lib/ui/format.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { forAmount, kcal } from '#lib/ui/portion.ts';

	let { data } = $props();

	const detail = (recipe: Recipe) =>
		`${kcal(forAmount(recipe.per100.calories, recipe.portionWeight))} per portion, makes ${fine(recipe.portions)}`;
</script>

<svelte:head>
	<title>Recipes - Macronaut</title>
</svelte:head>

<PageHeader title="Recipes">
	{#snippet actions()}
		<Button href="/recipes/new">Create a recipe</Button>
	{/snippet}
</PageHeader>

<div class="list">
	{#if data.recipes.length === 0}
		<p>Recipes will show here. Everyone on this install can log them.</p>
	{/if}
	{#each data.recipes as recipe (recipe.id)}
		<ListRow title={recipe.name} detail={detail(recipe)}>
			{#snippet end()}
				<Button
					variant="outlined"
					href={`/recipes/${recipe.id}` as PageRouteId}
					aria-label="View {recipe.name}"
				>
					View
				</Button>
			{/snippet}
		</ListRow>
	{/each}
</div>

<style>
	.list {
		max-width: 32rem;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}
</style>
