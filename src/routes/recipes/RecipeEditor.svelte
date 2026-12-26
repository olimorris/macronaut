<!-- A recipe's name, ingredients and size. Nothing is stored until "Save recipe". -->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { Recipe } from '#lib/server/recipes/index.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import Button from '#lib/ui/Button.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import FoodSearch from '#lib/ui/FoodSearch.svelte';
	import { editable } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { forAmount, kcal, quantity } from '#lib/ui/portion.ts';
	import TextField from '#lib/ui/TextField.svelte';

	interface Props {
		title: string;
		/** The recipe being changed. */
		recipe?: Recipe;
		/** Where closing goes. */
		back: string;
		/** Why the last save was refused. */
		message?: string;
	}

	let { title, recipe, back, message }: Props = $props();

	// The page makes this again for another recipe, so these only need the first values.
	const first = untrack(() => recipe);
	let name = $state(first?.name ?? '');
	let portions = $state(first ? editable(first.portions) : '');
	let cookedWeight = $state(editable(first?.cookedWeight ?? null));
	let made = 0;
	let ingredients = $state.raw(
		(first?.ingredients ?? []).map((ingredient) => ({ key: made++, ...ingredient }))
	);

	/** What's open over the recipe. An `at` is the ingredient being changed, and none adds one. */
	let open = $state<null | { view: 'search' } | { view: 'amount'; food: FoodResult; at?: number }>(
		null
	);
	let query = $state('');

	let sent = $derived(
		JSON.stringify(
			ingredients.map(({ food, amount }) => ({ source: food?.source, foodId: food?.id, amount }))
		)
	);
	/** A food that's gone can't be saved again. */
	let broken = $derived(ingredients.some(({ food }) => !food));

	/** `food` is the one that's open, with any newer values from refreshing it. */
	async function put(amount: number, food: FoodResult) {
		if (open?.view !== 'amount') return;
		const { at } = open;
		ingredients =
			at === undefined
				? [...ingredients, { key: made++, food, amount }]
				: ingredients.map((old) => (old.key === at ? { key: at, food, amount } : old));
		open = null;
		query = '';
	}
</script>

{#if open === null}
	<div class="screen">
		<PageHeader {title}>
			{#snippet actions()}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="round" href={back} aria-label="Close"><CloseIcon /></a>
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
				label="Cooked weight (g), optional"
				hint="Without it, the ingredients' weights are added up. 1 ml counts as 1 g."
				name="cookedWeight"
				inputmode="decimal"
				autocomplete="off"
				bind:value={cookedWeight}
			/>
			<input type="hidden" name="ingredients" value={sent} />
		</form>

		<section aria-labelledby="ingredients">
			<h2 id="ingredients">Ingredients</h2>
			{#if ingredients.length === 0}
				<p>No ingredients yet.</p>
			{/if}
			<div>
				{#each ingredients as { key, food, amount } (key)}
					{const what = $derived(food ? foodName(food) : 'A food that no longer exists')}
					<ListRow
						title={what}
						detail={food
							? `${quantity(amount, food.per)}, ${kcal(forAmount(food.calories, amount))}`
							: 'Remove it to save the recipe'}
						onclick={food ? () => (open = { view: 'amount', food, at: key }) : undefined}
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
				{/each}
			</div>
			<Button variant="outlined" size="large" onclick={() => (open = { view: 'search' })}>
				Add an ingredient
			</Button>
		</section>

		<p role="alert">{message}</p>
		<Button type="submit" size="large" form="recipe" disabled={broken}>Save recipe</Button>
	</div>
{:else}
	<div class="screen">
		<!-- Focused, because what had the focus has gone. -->
		<button
			type="button"
			class="round"
			aria-label="Back to the recipe"
			onclick={() => (open = null)}
			{@attach (button) => button.focus()}
		>
			<ChevronIcon direction="left" />
		</button>
		{#if open.view === 'search'}
			<FoodSearch bind:query ingredientsOnly onpick={(food) => (open = { view: 'amount', food })} />
		{:else}
			{const at = $derived(open.at)}
			<AmountPanel
				food={open.food}
				start={ingredients.find(({ key }) => key === at)?.amount}
				label={at === undefined ? 'Add to recipe' : 'Change amount'}
				onadd={put}
			/>
		{/if}
	</div>
{/if}

<style>
	.screen,
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		width: 100%;
		max-width: 32rem;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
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

	p[role='alert'] {
		color: var(--color-text);
		font-weight: 600;
	}

	p[role='alert']:empty {
		display: none;
	}

	.round {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}
</style>
