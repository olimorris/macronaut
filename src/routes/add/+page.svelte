<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import BarcodeIcon from '#lib/ui/BarcodeIcon.svelte';
	import Button from '#lib/ui/Button.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import DirectEntry from '#lib/ui/DirectEntry.svelte';
	import FoodForm from '#lib/ui/FoodForm.svelte';
	import FoodSearch from '#lib/ui/FoodSearch.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import { addToLog } from '#lib/ui/log.svelte.ts';
	import { isMeal, MEAL_LABELS, mealAt, MEALS, type Meal } from '#lib/ui/meals.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PlusIcon from '#lib/ui/PlusIcon.svelte';
	import { forAmount, kcal, quantity } from '#lib/ui/portion.ts';
	import type { Fields } from '#lib/ui/sender.ts';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => data.meal));
	let query = $state('');
	/** What's open over the list: a food's amount panel, typed-in values, or a new food. */
	let open = $state<{ food: FoodResult; start?: number } | 'direct' | 'create' | null>(
		untrack(() => (data.picked ? { food: data.picked } : null))
	);
	/** The often-logged food whose plus button is waiting for the server. */
	let adding = $state<string | null>(null);

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	let title = $derived(meal ? `Add to ${MEAL_LABELS[meal].toLowerCase()}` : 'Add food');
	// Today's own address has no day, so that it moves on at midnight.
	let backHref = $derived(
		data.day === data.today ? resolve('/') : `${resolve('/')}?day=${data.day}`
	);

	/** Brings someone back here from editing the food that's open. */
	let back = $derived(
		`?meal=${meal}${data.day === data.today ? '' : `&day=${data.day}`}` as `?${string}`
	);

	async function add(what: string, fields: Fields) {
		// Back to Today, which shows the entry and offers to undo it.
		if (await addToLog({ action: 'add', day: data.day, meal: meal!, what, fields })) {
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(backHref);
		}
	}

	const addFood = (food: FoodResult, amount: number) =>
		add(food.name, [
			['source', food.source],
			['foodId', String(food.id)],
			['amount', String(amount)]
		]);

	async function addOpened(amount: number) {
		if (open !== null && typeof open === 'object') await addFood(open.food, amount);
	}

	async function addUsual(food: FoodResult, amount: number) {
		adding = `${food.source}-${food.id}`;
		await addFood(food, amount);
		adding = null;
	}
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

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

		<FoodSearch bind:query onpick={(food) => (open = { food })}>
			{#snippet beside()}
				<Button size="large" href="/scan" query="?day={data.day}{meal ? `&meal=${meal}` : ''}">
					<BarcodeIcon />
					Scan
				</Button>
			{/snippet}
			{#if meal}
				<section aria-labelledby="often">
					<h2 id="often">Often at {MEAL_LABELS[meal].toLowerCase()}</h2>
					{#if data.often[meal].length === 0}
						<p>Foods you log at {MEAL_LABELS[meal].toLowerCase()} will show here.</p>
					{:else}
						<div>
							{#each data.often[meal] as { food, amount } (`${food.source}-${food.id}`)}
								<ListRow
									title={food.name}
									detail="{quantity(amount, food.per)}, {kcal(forAmount(food.calories, amount))}"
									onclick={() => (open = { food, start: amount })}
								>
									{#snippet end()}
										<Button
											variant="round"
											tinted
											label="Add {food.name}"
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
		</FoodSearch>

		<!-- A row, so that other ways of adding can sit beside this one. -->
		<div class="other-ways">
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
			<Button
				variant="outlined"
				size="large"
				href="/meals"
				query="?day={data.day}{meal ? `&meal=${meal}` : ''}"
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

<Notice />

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
		margin: auto calc(-1 * var(--space-5)) calc(-1 * (var(--space-7) + var(--safe-bottom)));
		padding: var(--space-7) var(--space-5) calc(var(--space-7) + var(--safe-bottom));
		border-top: 1px solid var(--color-line);
		border-radius: 28px 28px 0 0;
	}

	@media (min-width: 768px) {
		.other-ways {
			margin-top: 0;
		}

		.sheet {
			margin: 0;
			border: 1px solid var(--color-line);
			border-radius: 28px;
			padding-bottom: var(--space-7);
		}
	}
</style>
