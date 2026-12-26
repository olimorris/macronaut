<!-- Add food, online and offline. Offline it only has what's saved on the device. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { toLog, type ToLog } from '#lib/offline/waiting.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { OftenFoods } from '#lib/server/log/often.ts';
	import AmountPanel from './AmountPanel.svelte';
	import BarcodeIcon from './BarcodeIcon.svelte';
	import Button from './Button.svelte';
	import ChevronIcon from './ChevronIcon.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import DirectEntry from './DirectEntry.svelte';
	import { foodName } from './food-name.ts';
	import FoodForm from './FoodForm.svelte';
	import FoodSearch from './FoodSearch.svelte';
	import ListRow from './ListRow.svelte';
	import { addToLog } from './log.svelte.ts';
	import { isMeal, MEAL_LABELS, mealAt, MEALS, type Meal } from './meals.ts';
	import PlusIcon from './PlusIcon.svelte';
	import { forAmount, kcal, quantity } from './portion.ts';
	import type { Fields } from './sender.ts';

	interface Props {
		/** Whose log it's added to. */
		account: string;
		day: string;
		today: string;
		/** Null to have the device pick one from its own clock. */
		meal: Meal | null;
		/** Null if none are saved on this device. */
		often: OftenFoods | null;
		/** A food to open the amount panel on. */
		picked?: FoodResult | null;
		/** Shown without the server, from what's saved. */
		saved?: boolean;
	}

	let { account, day, today, meal: asked, often, picked = null, saved = false }: Props = $props();

	let offline = $derived(saved || connection.offline);

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => asked));
	let query = $state('');
	/** What's open over the list: a food's amount panel, typed-in values, or a new food. */
	let open = $state<
		{ food: FoodResult; start?: number; often?: boolean } | 'direct' | 'create' | null
	>(untrack(() => (picked ? { food: picked } : null)));
	/** The often-logged food whose plus button is waiting for the server. */
	let adding = $state<string | null>(null);

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	// An amount that's being chosen would be lost if the page was opened again.
	$effect(() => {
		connection.busy = open !== null || adding !== null;
		return () => (connection.busy = false);
	});

	let title = $derived(meal ? `Add to ${MEAL_LABELS[meal].toLowerCase()}` : 'Add food');
	// Today's own address has no day, so that it moves on at midnight.
	let backHref = $derived(day === today ? resolve('/') : `${resolve('/')}?day=${day}`);

	/** Brings someone back here from editing the food that's open. */
	let back = $derived(`?meal=${meal}${day === today ? '' : `&day=${day}`}` as `?${string}`);

	async function add(what: string, fields: Fields, items?: ToLog[]) {
		// Back to Today, which shows the entry and offers to undo it.
		if (await addToLog({ action: 'add', account, day, meal: meal!, what, fields, items })) {
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(backHref);
		}
	}

	/** Only an often-logged food can wait on the device. Any other has to be saved straight away. */
	const addFood = (food: FoodResult, amount: number, isOften = false) =>
		add(
			foodName(food),
			[
				['source', food.source],
				['foodId', String(food.id)],
				['amount', String(amount)]
			],
			isOften ? [toLog(food, amount)] : undefined
		);

	/** `food` is the one that was opened, with any newer values from refreshing it. */
	async function addOpened(amount: number, food: FoodResult) {
		if (open !== null && typeof open === 'object') await addFood(food, amount, open.often);
	}

	async function addUsual(food: FoodResult, amount: number) {
		adding = `${food.source}-${food.id}`;
		await addFood(food, amount, true);
		adding = null;
	}
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

{#snippet oftenList()}
	{#if meal}
		<section aria-labelledby="often">
			<h2 id="often">Often at {MEAL_LABELS[meal].toLowerCase()}</h2>
			{#if !often}
				<p>None are saved on this device yet. Open Macronaut once with a connection.</p>
			{:else if often[meal].length === 0}
				<p>Foods you log at {MEAL_LABELS[meal].toLowerCase()} will show here.</p>
			{:else}
				<div>
					{#each often[meal] as { food, amount } (`${food.source}-${food.id}`)}
						<ListRow
							title={foodName(food)}
							detail="{quantity(amount, food.per)}, {kcal(forAmount(food.calories, amount))}"
							onclick={() => (open = { food, start: amount, often: true })}
						>
							{#snippet end()}
								<Button
									variant="round"
									tinted
									label="Add {foodName(food)}"
									disabled={adding !== null}
									onclick={() => addUsual(food, amount)}
								>
									<PlusIcon />
								</Button>
							{/snippet}
						</ListRow>
					{/each}
				</div>
			{/if}
		</section>
	{/if}
{/snippet}

<div class={['screen', { picked: open !== null }]}>
	{#if open === null}
		<header>
			<h1>
				{title}
				<span class="chevron" aria-hidden="true"><ChevronIcon direction="right" /></span>
				<!-- The title is the meal picker: the list lies over it, unseen. -->
				<select
					aria-label="Meal"
					value={meal}
					disabled={meal === null}
					onchange={(event) => {
						const chosen = event.currentTarget.value;
						if (isMeal(chosen)) meal = chosen;
					}}
				>
					{#each MEALS as option (option)}
						<option value={option}>{MEAL_LABELS[option]}</option>
					{/each}
				</select>
			</h1>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="round" href={backHref} aria-label="Close"><CloseIcon /></a>
		</header>

		{#if offline}
			<p>
				You can add foods you often log, and saved meals. They send when you're back online with
				Macronaut open. Searching, scanning, typing in calories, recipes and creating a food need a
				connection.
			</p>
			{@render oftenList()}
		{:else}
			<FoodSearch bind:query onpick={(food) => (open = { food })}>
				{#snippet beside()}
					<Button size="large" href="/scan" query="?day={day}{meal ? `&meal=${meal}` : ''}">
						<BarcodeIcon />
						Scan
					</Button>
				{/snippet}
				{@render oftenList()}
			</FoodSearch>
		{/if}

		<!-- A row, so that other ways of adding can sit beside this one. -->
		<div class="other-ways">
			{#if !offline}
				<Button
					variant="outlined"
					size="large"
					disabled={meal === null}
					onclick={() => (open = 'direct')}
				>
					Type in calories
				</Button>
				<Button
					variant="outlined"
					size="large"
					disabled={meal === null}
					onclick={() => (open = 'create')}
				>
					Create a food
				</Button>
				<Button variant="outlined" size="large" href="/recipes">Recipes</Button>
			{/if}
			<Button
				variant="outlined"
				size="large"
				href="/meals"
				query="?day={day}{meal ? `&meal=${meal}` : ''}"
			>
				Saved meals
			</Button>
		</div>
	{:else if meal}
		<!-- Focused, because what had the focus has gone. -->
		<button
			type="button"
			class="round"
			aria-label="Back to add food"
			onclick={() => (open = null)}
			{@attach (button) => button.focus()}
		>
			<ChevronIcon direction="left" />
		</button>
		<div class="sheet">
			{#if open === 'direct'}
				<DirectEntry {meal} onadd={add} />
			{:else if open === 'create'}
				<FoodForm
					action="?/create"
					submit="Save food"
					onsaved={(saved) => (open = { food: saved.food as FoodResult })}
				>
					{#snippet heading()}
						<h2 class="form-title">Create a food</h2>
					{/snippet}
				</FoodForm>
			{:else}
				<AmountPanel food={open.food} start={open.start} {meal} {back} onadd={addOpened} />
			{/if}
		</div>
	{/if}
</div>

<style>
	.screen {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-6);
		width: 100%;
		max-width: 32rem;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h1 {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
		font-family: var(--font-display);
		font-weight: 600;
		font-size: var(--text-title);
		letter-spacing: -0.02em;
	}

	h1:has(select:focus-visible) {
		outline: 2px solid var(--color-accent);
		outline-offset: 2px;
	}

	.chevron {
		display: grid;
		color: var(--color-quiet);
		transform: rotate(90deg);
	}

	select {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
		font-size: var(--text-medium);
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

	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	h2 {
		color: var(--color-quiet);
		font-size: var(--text-base);
		font-weight: 600;
	}

	.form-title {
		color: var(--color-text);
		font-family: var(--font-display);
		font-size: 1.625rem;
		letter-spacing: -0.02em;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	.other-ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: auto;
	}

	.other-ways :global(.button) {
		flex: 1 0 auto;
	}

	/* On a phone the panel sits at the bottom of the screen. */
	.sheet {
		margin: auto calc(-1 * var(--page-pad-right)) calc(-1 * var(--page-pad-bottom))
			calc(-1 * var(--page-pad-left));
		padding: var(--space-7) var(--page-pad-right) var(--page-pad-bottom) var(--page-pad-left);
		border-top: 1px solid var(--color-line);
		border-radius: 28px 28px 0 0;
	}

	:global(:root[data-layout]) .screen {
		max-width: none;
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) {
		.screen {
			gap: var(--space-5);

			/* Tighter rows, so that more foods show. */
			section :global(.row) {
				padding: 9px 0;
			}

			section :global(.title) {
				font-size: var(--text-medium);
			}
		}

		h1 {
			font-size: 1.5rem;
		}

		.sheet {
			--panel-gap: 14px;

			padding-top: var(--space-5);
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .other-ways {
			margin-top: 0;
		}

		:global(:where(:root:not([data-layout='split']))) .sheet {
			margin: 0;
			border: 1px solid var(--color-line);
			border-radius: 28px;
			padding-bottom: var(--space-7);
		}
	}
</style>
