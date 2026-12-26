<!-- How much of a picked food was eaten, what that comes to, and the button that logs it. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import { ask } from './ask.ts';
	import Button from './Button.svelte';
	import { foodName } from './food-name.ts';
	import { editable, parseNumber, whole } from './format.ts';
	import { MEAL_LABELS, type Meal } from './meals.ts';
	import OffCredit from './OffCredit.svelte';
	import { forAmount, less, more, quantity } from './portion.ts';
	import Switch from './Switch.svelte';

	interface Props {
		food: FoodResult;
		/** The amount to start at. Without one it's the first portion, or 100. */
		start?: number;
		/** The meal it's added to, which the button names unless there's a `label`. */
		meal?: Meal;
		label?: string;
		/** The day and meal to come back to after editing the food, such as `?meal=lunch`. */
		back?: `?${string}`;
		/** Resolves once the add has been tried. */
		onadd: (amount: number, food: FoodResult) => Promise<unknown>;
	}

	let { food: given, start, meal, label, back, onadd }: Props = $props();

	const uid = $props.id();

	/** The food as Open Food Facts has it now, once someone has refreshed it. */
	let refreshed = $state.raw<FoodResult | null>(null);
	let food = $derived(refreshed ?? given);
	let refreshing = $state(false);
	/** How the refresh went. */
	let outcome = $state('');

	const SOURCES: Record<string, string> = { cofid: 'CoFID', off: 'Open Food Facts' };

	/** A recipe can be measured in its portions, and starts that way. This is one, in grams. */
	let portionSize = $derived(
		food.source === 'recipe' ? (food.portions[0]?.multiplier ?? 0) * 100 : 0
	);

	/** True when the field can show this many grams as portions without rounding them away. */
	const inPortions = (grams: number) => {
		const count = grams / portionSize;
		return Math.abs(count * 100 - Math.round(count * 100)) < 1e-6;
	};

	// The panel is made again for each food, so these only need the first values.
	let measure = $state<'portions' | 'grams'>(
		untrack(() =>
			portionSize && (start === undefined || inPortions(start)) ? 'portions' : 'grams'
		)
	);
	let text = $state(
		untrack(() => {
			if (measure === 'portions') return editable(start === undefined ? 1 : start / portionSize);
			return editable(start ?? (food.portions[0]?.multiplier ?? 1) * 100);
		})
	);
	let sending = $state(false);

	/** What one of the number in the field weighs. */
	let unit = $derived(measure === 'portions' ? portionSize : 1);
	let step = $derived(measure === 'portions' ? 0.5 : 10);
	let typed = $derived(parseNumber(text));
	let amount = $derived(typed !== null && typed > 0 ? typed * unit : null);

	/** Keeps the amount when changing what it's measured in. */
	function measureIn(next: 'portions' | 'grams') {
		if (next === measure) return;
		if (amount !== null) text = editable(next === 'portions' ? amount / portionSize : amount);
		measure = next;
	}

	let hundred = $derived({ name: quantity(100, food.per), amount: 100 });
	/** The buttons under the field, with the number each one puts in it. */
	let portions = $derived(
		measure === 'portions'
			? [
					{ name: '½ portion', amount: 0.5 },
					{ name: '1 portion', amount: 1 },
					{ name: '2 portions', amount: 2 }
				]
			: [
					hundred,
					...food.portions
						// Some foods come with their own "100 g".
						.filter(({ name }) => name !== hundred.name)
						// Rounded as the field rounds it, so a chosen portion equals the amount: 1.1 * 100
						// isn't 110.
						.map(({ name, multiplier }) => ({
							name,
							amount: parseNumber(editable(multiplier * 100))
						}))
				]
	);

	let numbers = $derived(
		(
			[
				['calories', 'kcal', ''],
				['protein', 'Protein', ' g'],
				['carbs', 'Carbs', ' g'],
				['fat', 'Fat', ' g']
			] as const
		).map(([nutrient, label, unit]) => {
			const value = amount === null ? null : forAmount(food[nutrient], amount);
			const shown = amount === null ? '–' : value === null ? 'Unknown' : whole(value) + unit;
			return { label, shown, unknown: amount !== null && value === null };
		})
	);

	/**
	 * Only someone's own created foods, and Open Food Facts foods, can be changed. Without a `meal`
	 * the panel is part of a form, such as a saved meal's, and leaving would lose what's in it.
	 */
	let change = $derived.by(() => {
		// A recipe is changed from its own page.
		if (!meal || food.source === 'recipe' || connection.offline) return null;
		if (food.source === 'off') return 'Fix these values';
		return food.mine ? 'Edit this food' : null;
	});

	async function refresh() {
		refreshing = true;
		outcome = '';
		const answer = await ask('refresh', { foodId: String(food.id) });
		if (answer.data) refreshed = answer.data.food as FoodResult;
		outcome = answer.data ? 'Up to date.' : `${answer.problem} The saved values haven't changed.`;
		refreshing = false;
	}

	async function add(event: SubmitEvent) {
		event.preventDefault();
		if (amount === null) return;
		sending = true;
		await onadd(amount, food);
		sending = false;
	}
</script>

<form class="panel" onsubmit={add} novalidate>
	<div class="heading">
		<h2>{foodName(food)}</h2>
		<span class="quiet">
			{food.calories === null ? 'Calories unknown' : `${whole(food.calories)} kcal`} per 100 {food.per}{SOURCES[
				food.source
			]
				? `, from ${SOURCES[food.source]}`
				: ''}{food.fixed ? ', with your fix' : ''}{portionSize
				? `. 1 portion is ${quantity(portionSize, 'g')}`
				: ''}
		</span>
		{#if change}
			<!-- Built with `resolve`, then given its query. -->
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={resolve('/foods/[source]/[id]', { source: food.source, id: String(food.id) }) +
					(back ?? '')}
			>
				{change}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/if}
	</div>

	{#if portionSize}
		<Switch
			label="Measure in"
			options={[
				{ value: 'portions', label: 'Portions' },
				{ value: 'grams', label: 'Grams' }
			]}
			bind:value={() => measure, (next) => measureIn(next!)}
		/>
	{/if}

	<div class="amount">
		<button
			type="button"
			aria-label="Less"
			disabled={amount === null}
			onclick={() => (text = editable(less(typed!, step)))}
		>
			<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
				<path d="M3 10h14" stroke="currentColor" stroke-width="2.2" />
			</svg>
		</button>
		<div class="typed">
			<label class="visually-hidden" for="{uid}-amount">
				{measure === 'portions' ? 'Number of portions' : `Amount in ${food.per}`}
			</label>
			<input
				id="{uid}-amount"
				type="text"
				inputmode="decimal"
				autocomplete="off"
				size={Math.max(text.length, 1)}
				aria-invalid={amount === null ? 'true' : undefined}
				bind:value={text}
			/>
			<span aria-hidden="true">
				{measure === 'grams' ? food.per : typed === 1 ? 'portion' : 'portions'}
			</span>
		</div>
		<button
			type="button"
			aria-label="More"
			onclick={() => (text = editable(more(amount === null ? 0 : typed!, step)))}
		>
			<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
				<path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="2.2" />
			</svg>
		</button>
	</div>

	<div class="portions" role="group" aria-label="Common portions">
		{#each portions as portion (portion.name)}
			<button
				type="button"
				aria-pressed={amount !== null && typed === portion.amount}
				onclick={() => (text = editable(portion.amount))}
			>
				{portion.name}
			</button>
		{/each}
	</div>

	<dl aria-live="polite">
		{#each numbers as number (number.label)}
			<div>
				<dt>{number.label}</dt>
				<dd class={{ unknown: number.unknown }}>{number.shown}</dd>
			</div>
		{/each}
	</dl>

	<Button type="submit" size="large" disabled={amount === null || sending}>
		{label ?? `Add to ${MEAL_LABELS[meal!].toLowerCase()}`}
	</Button>

	{#if food.source === 'off'}
		<div class="source">
			{#if connection.offline}
				<span class="quiet">Refreshing from Open Food Facts needs a connection.</span>
			{:else}
				<Button variant="outlined" disabled={refreshing} onclick={refresh}>
					{refreshing ? 'Refreshing…' : 'Refresh from Open Food Facts'}
				</Button>
			{/if}
			<!-- Always here, because screen readers only announce changes to a region they know about. -->
			<span class="quiet" role="status">{outcome}</span>
			<OffCredit barcode={food.barcode} />
		</div>
	{/if}
</form>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--panel-gap, 22px);
	}

	.heading {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	h2 {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.625rem;
		letter-spacing: -0.02em;
	}

	.quiet {
		color: var(--color-quiet);
		font-size: var(--text-base);
	}

	.source {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-2);
	}

	[role='status']:empty {
		display: none;
	}

	.heading a {
		display: flex;
		align-items: center;
		align-self: flex-start;
		min-height: var(--tap);
		font-size: var(--text-base);
		font-weight: 600;
	}

	.amount {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-2);
		border-radius: 16px;
		background: var(--color-soft);
	}

	.amount button {
		display: grid;
		flex: none;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border: 0;
		border-radius: var(--radius-medium);
		background: var(--color-bg);
		color: var(--color-text);
	}

	.typed {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 0.3ch;
		min-width: 0;
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.875rem;
	}

	input {
		min-width: 2ch;
		max-width: 7ch;
		field-sizing: content;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--color-text);
		font-weight: 600;
		text-align: right;
	}

	input[aria-invalid] {
		text-decoration: underline wavy;
	}

	.portions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.portions button {
		flex: 1 0 auto;
		white-space: nowrap;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-line);
		border-radius: var(--radius-pill);
		background: var(--color-bg);
		color: var(--color-text);
		font-size: var(--text-base);
		font-weight: 500;
	}

	.portions button[aria-pressed='true'] {
		border: 2px solid var(--color-accent);
		background: var(--color-tint);
		color: var(--color-accent);
		font-weight: 600;
	}

	dl {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-2);
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-small);
	}

	/* The number sits above its name. */
	dl div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: flex-end;
		gap: 3px;
	}

	dd {
		margin: 0;
		color: var(--color-text);
		font-weight: 600;
		font-size: var(--text-logo);
	}

	dd.unknown {
		font-size: var(--text-medium);
		line-height: 1.5;
	}

	/* A folding phone, closed or open on its side, is short: each number sits beside its name. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) dl {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;

		div {
			flex-direction: row-reverse;
			align-items: baseline;
			gap: var(--space-1);
		}

		dt {
			text-transform: lowercase;
		}

		dd {
			font-size: var(--text-base);
		}
	}
</style>
