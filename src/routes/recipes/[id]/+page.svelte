<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageRouteId } from '$app/types';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import { fine, whole } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { RARELY_GIVEN } from '#lib/ui/nutrition.ts';
	import { forAmount, kcal, quantity } from '#lib/ui/portion.ts';

	let { data } = $props();

	let recipe = $derived(data.recipe);
	let confirming = $state(false);

	const NUTRIENTS = [
		['calories', 'Calories', 'kcal'],
		['protein', 'Protein', 'g'],
		['carbs', 'Carbs', 'g'],
		['fat', 'Fat', 'g'],
		['saturatedFat', 'Saturated fat', 'g'],
		['sugar', 'Sugar', 'g'],
		['fibre', 'Fibre', 'g'],
		['salt', 'Salt', 'g'],
		['alcohol', 'Alcohol', 'g'],
		['caffeine', 'Caffeine', 'mg']
	] as const;

	const quiet: readonly string[] = RARELY_GIVEN;

	let rows = $derived(
		NUTRIENTS.map(([nutrient, label, unit]) => {
			const { value, incomplete } = recipe.totals[nutrient];
			/** The known part of the whole recipe, scaled to this many grams of it. */
			const cell = (grams: number) => {
				if (value === null) return 'Unknown';
				const part = (value * grams) / recipe.weight;
				return `${unit === 'kcal' ? whole(part) : fine(part)} ${unit}`;
			};
			return {
				label,
				/** Said under the table for these, in place of on each number. */
				quiet: quiet.includes(nutrient),
				gaps: incomplete,
				incomplete: incomplete && value !== null && !quiet.includes(nutrient),
				cells: [cell(recipe.portionWeight), cell(100), cell(recipe.weight)]
			};
		})
	);
</script>

<svelte:head>
	<title>{recipe.name} - Macronaut</title>
</svelte:head>

<PageHeader title={recipe.name}>
	{#snippet actions()}
		<a class="close" href={resolve('/recipes')} aria-label="Close"><CloseIcon /></a>
	{/snippet}
</PageHeader>

<div class="body">
	<p>
		Makes {fine(recipe.portions)}
		{recipe.portions === 1 ? 'portion' : 'portions'} of {quantity(recipe.portionWeight, 'g')}.
		{recipe.cookedWeight === null ? 'The ingredients weigh' : 'Cooked, it weighs'}
		{quantity(recipe.weight, 'g')}.
	</p>

	<section aria-labelledby="ingredients">
		<h2 id="ingredients">Ingredients</h2>
		<div>
			{#each recipe.ingredients as { food, amount }, index (index)}
				<ListRow
					title={food ? foodName(food) : 'A food that no longer exists'}
					detail={food
						? `${quantity(amount, food.per)}, ${kcal(forAmount(food.calories, amount))}`
						: fine(amount)}
				/>
			{/each}
		</div>
	</section>

	<section aria-labelledby="nutrition">
		<h2 id="nutrition">Nutrition</h2>
		<table>
			<thead>
				<tr>
					<td></td>
					<th scope="col">Per portion</th>
					<th scope="col">Per 100 g</th>
					<th scope="col">Whole recipe</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.label)}
					<tr>
						<th scope="row">{row.label}</th>
						{#each row.cells as cell, column (column)}
							<td>
								{cell}
								{#if row.incomplete}
									<span>incomplete</span>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
		{#if rows.some((row) => row.gaps && !row.quiet)}
			<p>
				Some ingredients don't give every value. An incomplete total counts only the known ones, and
				it's logged as unknown.
			</p>
		{/if}
		{#if rows.some((row) => row.gaps && row.quiet)}
			<p>
				Alcohol and caffeine count only the ingredients that list them. If any don't, they're logged
				as unknown.
			</p>
		{/if}
	</section>

	{#if recipe.mine}
		<Button size="large" href={`/recipes/${recipe.id}/edit` as PageRouteId}>Edit recipe</Button>
		{#if confirming}
			<form method="POST" action="?/delete" {@attach sendForm()}>
				<p>
					Delete {recipe.name} for everyone? It can't be undone. Entries already logged and saved meals
					with it stay.
				</p>
				<Button type="submit" size="large">Yes, delete it</Button>
				<Button variant="outlined" size="large" onclick={() => (confirming = false)}>
					Keep it
				</Button>
			</form>
		{:else}
			<Button variant="outlined" size="large" onclick={() => (confirming = true)}>
				Delete recipe
			</Button>
		{/if}
	{/if}
</div>

<style>
	.body,
	section,
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.body {
		max-width: 32rem;
	}

	section {
		gap: var(--space-2);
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
		overflow-wrap: anywhere;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-base);
	}

	th,
	td {
		padding: var(--space-2) 0 var(--space-2) var(--space-2);
		border-bottom: 1px solid var(--color-line);
		text-align: right;
		vertical-align: top;
	}

	thead th {
		color: var(--color-quiet);
		font-size: var(--text-small);
		font-weight: 500;
	}

	tbody th {
		padding-left: 0;
		text-align: left;
		font-weight: 600;
	}

	td span {
		display: block;
		color: var(--color-quiet);
		font-size: var(--text-small);
	}

	.close {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}
</style>
