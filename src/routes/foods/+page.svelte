<!-- Everything of someone's own: their foods, saved meals and recipes. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { PageRouteId } from '$app/types';
	import type { MealToLog } from '#lib/server/meals/index.ts';
	import type { Recipe } from '#lib/server/recipes/index.ts';
	import { per100 } from '#lib/ui/AddResult.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import { foodName, words } from '#lib/ui/food-name.ts';
	import { fine, whole } from '#lib/ui/format.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import OffCredit from '#lib/ui/OffCredit.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import PlusIcon from '#lib/ui/PlusIcon.svelte';
	import { forAmount, kcal } from '#lib/ui/portion.ts';
	import Switch from '#lib/ui/Switch.svelte';
	import TextField from '#lib/ui/TextField.svelte';

	let { data } = $props();

	type Kind = 'foods' | 'meals' | 'recipes';

	let showing = $derived.by((): Kind => {
		const asked = page.url.searchParams.get('show');
		return asked === 'meals' || asked === 'recipes' ? asked : 'foods';
	});
	let query = $state('');

	/** Changes the address without adding to what Back goes through. */
	function show(kind: Kind) {
		const search = kind === 'foods' ? '' : `?show=${kind}`;
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(resolve('/foods') + search, { replace: true, reset: false });
	}

	const hasGap = ({ broken, calories }: MealToLog) => !broken && calories.incomplete;

	function mealDetail({ itemIds, calories, toLog, broken }: MealToLog): Row['detail'] {
		if (broken) return 'Has a food that no longer exists';
		const count = itemIds.length === 1 ? '1 item' : `${itemIds.length} items`;
		// With nothing known, the total is 0 and says nothing.
		if (toLog.every(({ values }) => values.calories === null)) return `${count}, ${kcal(null)}`;
		const total = `${count}, ${whole(calories.value)}`;
		return calories.incomplete ? [total, ' kcal'] : `${total} kcal`;
	}

	const recipeDetail = (recipe: Recipe) =>
		`${kcal(forAmount(recipe.per100.calories, recipe.portionWeight))} per portion, makes ${fine(recipe.portions)}`;

	interface Row {
		href: PageRouteId;
		name: string;
		detail: string | [string, string];
	}

	const foodRow = (food: (typeof data.created)[number]): Row => ({
		href: `/foods/${food.source}/${food.id}` as PageRouteId,
		name: foodName(food),
		detail: per100(food)
	});

	const KINDS: Record<Kind, { search: string; create: PageRouteId; creates: string }> = {
		foods: { search: 'Search foods', create: '/foods/new', creates: 'a food' },
		meals: { search: 'Search saved meals', create: '/meals/new', creates: 'a saved meal' },
		recipes: { search: 'Search recipes', create: '/recipes/new', creates: 'a recipe' }
	};
	let kind = $derived(KINDS[showing]);

	interface List {
		title?: string;
		rows: Row[];
		empty: string;
		/** Its rows are from Open Food Facts, which has to be credited. */
		credit?: boolean;
	}

	/** What the kind that's showing has, before searching. */
	let lists = $derived.by((): List[] => {
		if (showing === 'meals') {
			return [
				{
					rows: data.meals.map((meal) => ({
						href: `/meals/${meal.id}` as PageRouteId,
						name: meal.name,
						detail: mealDetail(meal)
					})),
					empty: 'Meals you save will show here. You can log one in one tap from Add food.'
				}
			];
		}
		if (showing === 'recipes') {
			return [
				{
					rows: data.recipes.map((recipe) => ({
						href: `/recipes/${recipe.id}` as PageRouteId,
						name: recipe.name,
						detail: recipeDetail(recipe)
					})),
					empty: 'Recipes you create will show here. Everyone on this server can log them.'
				}
			];
		}
		return [
			{
				title: 'Yours',
				rows: data.created.map(foodRow),
				empty: 'Foods you create will show here. Everyone on this server can log them.'
			},
			{
				title: 'Fixed by you',
				rows: data.fixed.map(foodRow),
				// Only Open Food Facts foods can be fixed.
				credit: true,
				empty: 'Foods from Open Food Facts that you fix will show here. Only you see your fixes.'
			}
		];
	});

	let wanted = $derived(words(query));
	const matches = ({ name }: Row) => {
		const has = words(name);
		return wanted.every((word) => has.some((one) => one.includes(word)));
	};
	/** While searching, only the lists with a match. */
	let found = $derived(
		lists
			.map((list) => ({ ...list, rows: list.rows.filter(matches) }))
			.filter((list) => wanted.length === 0 || list.rows.length > 0)
	);
</script>

<svelte:head>
	<title>Foods - Macronaut</title>
</svelte:head>

<div class="screen">
	<div class="top">
		<PageHeader title="Foods">
			{#snippet actions()}
				<Button variant="soft" href={kind.create} aria-label="Create {kind.creates}">
					<PlusIcon />Create
				</Button>
			{/snippet}
		</PageHeader>
	</div>

	<div class="search-box">
		<TextField
			variant="search"
			label={kind.search}
			placeholder={kind.search}
			autocomplete="off"
			bind:value={query}
		/>
	</div>
	<Switch
		label="Show"
		options={[
			{ value: 'foods', label: 'Foods' },
			{ value: 'meals', label: 'Saved meals' },
			{ value: 'recipes', label: 'Recipes' }
		]}
		bind:value={() => showing, (next) => show(next!)}
	/>

	{#each found as { title, rows, empty, credit } (title ?? showing)}
		<section aria-label={title ?? (showing === 'meals' ? 'Saved meals' : 'Recipes')}>
			{#if title}<h2>{title}</h2>{/if}
			{#if rows.length > 0}
				<Card as="ul" rows>
					{#each rows as { href, name, detail } (href)}
						<li><ListRow title={name} {detail} {href} /></li>
					{/each}
				</Card>
				{#if credit}
					<OffCredit />
				{/if}
			{:else}
				<p>{empty}</p>
			{/if}
		</section>
	{/each}
	{#if showing === 'meals' && data.meals.some(hasGap)}
		<p class="small">+ means a food's calories are unknown, so the total may be higher.</p>
	{/if}

	<!-- Always here, because screen readers only announce changes to a region they know about. -->
	<p class="none" role="status">{found.length === 0 ? `Nothing matches "${query.trim()}"` : ''}</p>
</div>

<Notice savedMeals />

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
		width: 100%;
		max-width: 32rem;
	}

	/* As tall as in the mockups, with the search box right below. */
	.top {
		display: grid;
		align-items: center;
		min-height: 3.5rem;
		margin: calc(-1 * var(--page-pad-top)) 0 calc(-1 * var(--gap-cards));
	}

	.search-box {
		display: flex;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
	}

	h2 {
		margin-top: var(--space-1);
		font-weight: 700;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	.small {
		font-size: var(--text-second);
	}

	.none {
		padding: 2.5rem var(--space-5);
		text-align: center;
		overflow-wrap: anywhere;
	}

	.none:empty {
		display: none;
	}

	:global(:root[data-layout]) .screen {
		max-width: none;
	}

	/* Open on its side, it stays left of the fold. */
	:global(:root[data-layout='split']) .screen {
		max-width: calc(50vw - var(--page-pad-left) - var(--page-side));
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .top {
			margin-top: 0;
		}
	}
</style>
