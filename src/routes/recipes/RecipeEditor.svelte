<!-- A recipe's name, ingredients and size. Nothing is stored until "Save recipe". -->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { PageRouteId } from '$app/types';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { OwnRecipe } from '#lib/server/recipes/index.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import { amountField, amountText, unitName, type FoodUnit } from '#lib/ui/food-unit.ts';
	import FoodSearch from '#lib/ui/FoodSearch.svelte';
	import { editable } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { forAmount, kcal } from '#lib/ui/portion.ts';
	import TextField from '#lib/ui/TextField.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';

	interface Props {
		title: string;
		/** What amounts are typed and shown in. */
		foodUnit?: FoodUnit;
		/** The recipe being changed. */
		recipe?: OwnRecipe;
		/** Where closing goes. */
		back: string;
		/** Why the last save was refused. */
		message?: string;
	}

	let { title, foodUnit = 'g', recipe, back, message }: Props = $props();

	/** Its address, and what's put after it. */
	let [place, search] = $derived(back.split(/(?=\?)/));

	// The page makes this again for another recipe, so these only need the first values.
	const first = untrack(() => recipe);
	let name = $state(first?.name ?? '');
	let portions = $state(first ? editable(first.portions) : '');
	const unit = untrack(() => foodUnit);
	const shownWeight = amountField(first?.cookedWeight ?? null, 'g', unit);
	let cookedWeight = $state(shownWeight);
	let nextKey = 0;
	let ingredients = $state.raw(
		(first?.ingredients ?? []).map((ingredient) => ({ key: nextKey++, ...ingredient }))
	);

	/** What's open over the recipe. With no `ingredientKey`, it adds an ingredient. */
	let open = $state<
		null | { view: 'search' } | { view: 'amount'; food: FoodResult; ingredientKey?: number }
	>(null);
	let query = $state('');

	let ingredientsJson = $derived(
		JSON.stringify(
			ingredients.map(({ food, amount }) => ({ source: food?.source, foodId: food?.id, amount }))
		)
	);
	/** A food that's gone can't be saved again. */
	let broken = $derived(ingredients.some(({ food }) => !food));

	/** `food` is the one that's open, with any newer values from refreshing it. */
	async function put(amount: number, food: FoodResult) {
		if (open?.view !== 'amount') return;
		const { ingredientKey } = open;
		ingredients =
			ingredientKey === undefined
				? [...ingredients, { key: nextKey++, food, amount }]
				: ingredients.map((old) =>
						old.key === ingredientKey ? { key: ingredientKey, food, amount } : old
					);
		open = null;
		query = '';
	}
</script>

{#if open === null}
	<div class="screen">
		<PageHeader {title}>
			{#snippet actions()}
				<Button variant="round" label="Close" href={place as PageRouteId} query={search}>
					<CloseIcon />
				</Button>
			{/snippet}
		</PageHeader>

		<form id="recipe" method="POST" novalidate {@attach sendForm({ reset: false })}>
			<TextField
				variant="form"
				label="Recipe name"
				name="name"
				autocomplete="off"
				bind:value={name}
			/>
			<TextField
				variant="form"
				label="Portions it makes"
				name="portions"
				inputmode="decimal"
				autocomplete="off"
				bind:value={portions}
			/>
			<TextField
				variant="form"
				label="Cooked weight ({unitName('g', unit)}), optional"
				hint="Without it, the ingredients' weights are added up. {unit === 'g'
					? '1 ml counts as 1 g.'
					: "A drink's 1 fl oz counts as about 1 oz."}"
				name="cookedWeight"
				inputmode="decimal"
				autocomplete="off"
				bind:value={cookedWeight}
			/>
			<input type="hidden" name="unit" value={unit} />
			<input type="hidden" name="shown-cookedWeight" value={shownWeight} />
			<input type="hidden" name="ingredients" value={ingredientsJson} />
		</form>

		<section aria-labelledby="ingredients">
			<h2 id="ingredients">Ingredients</h2>
			{#if ingredients.length === 0}
				<p>No ingredients yet.</p>
			{:else}
				<Card as="ul" rows>
					{#each ingredients as { key, food, amount } (key)}
						{const what = $derived(food ? foodName(food) : 'A food that no longer exists')}
						<li>
							<ListRow
								title={what}
								detail={food
									? `${amountText(amount, food.per, unit)}, ${kcal(forAmount(food.calories, amount))}`
									: 'Remove it to save the recipe'}
								onclick={food
									? () => (open = { view: 'amount', food, ingredientKey: key })
									: undefined}
							>
								{#snippet end()}
									<Button
										variant="round"
										label="Remove {what}"
										onclick={() => (ingredients = ingredients.filter((other) => other.key !== key))}
									>
										<CloseIcon />
									</Button>
								{/snippet}
							</ListRow>
						</li>
					{/each}
				</Card>
			{/if}
			<Button variant="outlined" size="large" onclick={() => (open = { view: 'search' })}>
				Add an ingredient
			</Button>
		</section>

		{#if message}<WarningBox role="alert" title="Not saved yet">{message}</WarningBox>{/if}
		<Button type="submit" size="large" form="recipe" disabled={broken}>Save recipe</Button>
	</div>
{:else}
	<div class="screen">
		<!-- Focused, because what had the focus has gone. -->
		<div class="back">
			<Button
				variant="round"
				label="Back to the recipe"
				onclick={() => (open = null)}
				{@attach (button: HTMLElement) => button.focus()}
			>
				<ChevronIcon direction="left" size={22} />
			</Button>
		</div>
		{#if open.view === 'search'}
			<FoodSearch bind:query ingredientsOnly onpick={(food) => (open = { view: 'amount', food })} />
		{:else}
			{const ingredientKey = $derived(open.ingredientKey)}
			<AmountPanel
				food={open.food}
				foodUnit={unit}
				start={ingredients.find(({ key }) => key === ingredientKey)?.amount}
				label={ingredientKey === undefined ? 'Add to recipe' : 'Change amount'}
				onadd={put}
			/>
		{/if}
	</div>
{/if}

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		width: 100%;
		max-width: 32rem;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	/* The icon lines up with the page's edge, not the space around it that can be tapped. */
	.back {
		margin: 0 0 calc(-1 * var(--space-3)) calc(-1 * var(--space-2));
	}

	:global(:root[data-layout]) .screen {
		max-width: none;
	}

	/* Open on its side, it stays left of the fold. */
	:global(:root[data-layout='split']) .screen {
		max-width: calc(50vw - var(--page-pad-left) - var(--page-side));
	}
</style>
