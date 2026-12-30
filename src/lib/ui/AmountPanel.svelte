<!--
	How much of a picked food was eaten, what that comes to, and the button that logs it. It's part of
	the page, unless there's an `onclose`: then it slides up over it. Scan has it in a `sheet`.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { PageRouteId } from '$app/types';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import { per100 } from './AddResult.svelte';
	import { ask } from './ask.ts';
	import Button from './Button.svelte';
	import Chips from './Chips.svelte';
	import { foodName } from './food-name.ts';
	import {
		amountText,
		fromUnit,
		inUnit,
		unitName,
		type FoodUnit,
		type Measure
	} from './food-unit.ts';
	import { editable, parseNumber, whole } from './format.ts';
	import { notice } from './log.svelte.ts';
	import { MEAL_LABELS, type Meal } from './meals.ts';
	import OffCredit from './OffCredit.svelte';
	import Panel from './Panel.svelte';
	import { forAmount, quantity } from './portion.ts';
	import Stepper from './Stepper.svelte';
	import Switch from './Switch.svelte';
	import WarningBox from './WarningBox.svelte';

	interface Props {
		food: FoodResult;
		/** What amounts are typed and shown in. */
		foodUnit?: FoodUnit;
		/** The amount to start at. Without one it's the first portion, or 100. */
		start?: number;
		/** What the person last logged of it, if they have. It starts there, and says so. */
		last?: number;
		/** The meal it's added to, which the button names unless there's a `label`. */
		meal?: Meal;
		label?: string;
		/** The day and meal to come back to after editing the food, such as `?meal=lunch`. */
		back?: `?${string}`;
		/** Resolves once the add has been tried. */
		onadd: (amount: number, food: FoodResult) => Promise<unknown>;
		onclose?: () => void;
		/**
		 * It fills a sheet at the foot of the screen, and the meal is picked in it. What's needed least
		 * goes below the sheet, reached by scrolling, so the button stays at the foot of the screen. The
		 * sheet has to be `position: relative`, with `--page-side` as its sides.
		 */
		sheet?: boolean;
	}

	let {
		food: given,
		foodUnit = 'g',
		start,
		last,
		meal = $bindable(),
		label,
		back,
		onadd,
		onclose,
		sheet = false
	}: Props = $props();

	/** The food as Open Food Facts has it now, once someone has refreshed it. */
	let refreshed = $state.raw<FoodResult | null>(null);
	let food = $derived(refreshed ?? given);
	let refreshing = $state(false);
	/** How the refresh went. */
	let outcome = $state('');

	const SOURCES: Record<string, string> = {
		cofid: 'CoFID',
		usda: 'FoodData Central',
		off: 'Open Food Facts'
	};

	/** A recipe can be measured in its portions, and starts that way. This is one, in grams. */
	let portionSize = $derived(
		food.source === 'recipe' ? (food.portions[0]?.multiplier ?? 0) * 100 : 0
	);

	/** True when the field can show this many grams as portions without rounding them away. */
	const inPortions = (grams: number) => {
		const count = grams / portionSize;
		return Math.abs(count * 100 - Math.round(count * 100)) < 1e-6;
	};

	/** As the stepper shows it, so that a chosen portion equals the amount: 1.1 * 100 isn't 110. */
	const rounded = (value: number) => parseNumber(editable(value))!;

	/** An amount in g or ml as the number in the stepper. */
	const shownAs = (amount: number) => rounded(inUnit(amount, food.per, unit));

	// The panel is made again for each food, so these only need the first values. The stepper stays in
	// the unit it opened in.
	const unit = untrack(() => foodUnit);
	const first = untrack(() => last ?? start);
	let measure = $state<'portions' | 'grams'>(
		untrack(() =>
			portionSize && (first === undefined || inPortions(first)) ? 'portions' : 'grams'
		)
	);
	/** What it opens on by weight. */
	const opening = untrack(() => first ?? rounded((food.portions[0]?.multiplier ?? 1) * 100));
	/** The number in the stepper. Null while it isn't one above zero. */
	let typed = $state<number | null>(
		untrack(() =>
			measure === 'portions' ? rounded((first ?? portionSize) / portionSize) : shownAs(opening)
		)
	);
	/**
	 * An amount that wasn't typed, with the number the stepper shows for it. It's used exactly while
	 * the stepper still says that, as the number is rounded.
	 */
	let exactAmount = $state.raw<{ shown: number; amount: number; per: Measure } | null>(
		untrack(() => (measure === 'grams' ? { shown: typed!, amount: opening, per: food.per } : null))
	);
	let sending = $state(false);

	/** In g or ml. */
	let amount = $derived.by(() => {
		if (typed === null) return null;
		if (measure === 'portions') return typed * portionSize;
		if (exactAmount?.shown === typed && exactAmount.per === food.per) return exactAmount.amount;
		return fromUnit(typed, food.per, unit);
	});

	/** Puts an amount in the stepper by weight, without changing it. */
	function showExactAmount(exact: number) {
		typed = shownAs(exact);
		exactAmount = { shown: typed, amount: exact, per: food.per };
	}

	/** Keeps the amount when changing what it's measured in. */
	function measureIn(next: 'portions' | 'grams') {
		if (next === measure) return;
		const held = amount;
		measure = next;
		exactAmount = null;
		if (held === null) return;
		if (next === 'portions') typed = rounded(held / portionSize);
		// In grams, the amount is what the stepper says.
		else if (unit === 'g') typed = rounded(held);
		else showExactAmount(held);
	}

	/** Some foods come with their own "100 g". */
	let hundred = $derived(quantity(100, food.per));

	/** A portion's name and weight, without saying the weight twice. */
	function portionLabel(name: string, amount: number) {
		const weight = amountText(amount, food.per, unit);
		// "14 oz can" doesn't already say "4 oz".
		const said =
			unit === 'g'
				? name.includes(weight)
				: new RegExp(`(?<![\\d.,])${weight.replace('.', '\\.')}`).test(name);
		return said ? name : `${name}, ${weight}`;
	}

	/** The amounts under the stepper, each in g or ml, or a number of portions. */
	let commonAmounts = $derived(
		measure === 'portions'
			? [
					{ label: '½ portion', count: 0.5 },
					{ label: '1 portion', count: 1 },
					{ label: '2 portions', count: 2 }
				].map(({ label, count }) => ({ label, count, amount: count * portionSize }))
			: [
					{ label: amountText(100, food.per, unit), amount: 100 },
					...food.portions
						.filter(({ name }) => name !== hundred)
						.map(({ name, multiplier }) => {
							const amount = rounded(multiplier * 100);
							return { label: portionLabel(name, amount), amount };
						})
				].map((portion) => ({ ...portion, count: null }))
	);
	/** The one that was pressed, as two can be the same amount. */
	let pressed = $state(-1);
	let chosen = $derived(
		commonAmounts[pressed]?.amount === amount
			? pressed
			: commonAmounts.findIndex((portion) => portion.amount === amount)
	);

	function choose(index: number) {
		pressed = index;
		const { count, amount } = commonAmounts[index];
		if (count === null) showExactAmount(amount);
		else typed = count;
	}

	/** A dash until there's an amount to work it out from. */
	function numberText(value: number | null, suffix: string) {
		if (amount === null) return '–';
		if (value === null) return 'Unknown';
		return whole(value) + suffix;
	}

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
			return { label, shown: numberText(value, unit), unknown: amount !== null && value === null };
		})
	);

	let detail = $derived(
		[
			per100(food) +
				(SOURCES[food.source] ? `, from ${SOURCES[food.source]}` : '') +
				(food.fixed ? ', with your fix' : ''),
			portionSize ? `1 portion is ${amountText(portionSize, 'g', unit)}` : '',
			// A refresh can change its unit, and then the number means something else.
			last !== undefined && food.per === given.per
				? `Last time you had ${amountText(last, food.per, unit)}`
				: ''
		]
			.filter(Boolean)
			.join('. ')
	);

	/**
	 * Only someone's own created foods, and Open Food Facts foods, can be changed. Without a `meal`
	 * the panel is part of a form, such as a saved meal's, and leaving would lose what's in it.
	 */
	let editLabel = $derived.by(() => {
		// A recipe is changed from its own page.
		if (!meal || food.source === 'recipe' || connection.offline) return null;
		if (food.source === 'off') return 'Fix these values';
		return food.mine ? 'Edit this food' : null;
	});

	/** A meal in the picker. */
	const choice = (value: Meal) => ({ value, label: MEAL_LABELS[value] });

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

{#snippet refreshButton()}
	{#if food.source === 'off' && !connection.offline}
		<Button variant="outlined" disabled={refreshing} onclick={refresh}>
			{refreshing ? 'Refreshing…' : 'Refresh from Open Food Facts'}
		</Button>
	{/if}
{/snippet}

{#snippet credit()}
	{#if food.source === 'off'}
		{#if connection.offline}
			<p>Refreshing from Open Food Facts needs a connection.</p>
		{/if}
		<!-- Always here, because screen readers only announce changes to a region they know about. -->
		<p role="status">{outcome}</p>
		<OffCredit barcode={food.barcode} />
	{/if}
{/snippet}

{#snippet contents()}
	<form onsubmit={add} novalidate>
		{#if portionSize}
			<Switch
				label="Measure in"
				options={[
					{ value: 'portions', label: 'Portions' },
					{ value: 'grams', label: unit === 'g' ? 'Grams' : 'Ounces' }
				]}
				bind:value={() => measure, (next) => measureIn(next!)}
			/>
		{/if}

		<Stepper
			label={measure === 'portions'
				? 'Number of portions'
				: `Amount in ${unitName(food.per, unit)}`}
			unit={measure === 'grams' ? unitName(food.per, unit) : typed === 1 ? 'portion' : 'portions'}
			step={measure === 'portions' ? 0.5 : unit === 'g' ? 10 : 1}
			bind:value={typed}
		/>

		<Chips
			label="Common amounts"
			options={commonAmounts.map(({ label }, value) => ({ value, label }))}
			value={chosen}
			onchange={choose}
		/>

		<dl aria-live="polite">
			{#each numbers as number (number.label)}
				<div>
					<dt>{number.label}</dt>
					<dd class={{ unknown: number.unknown }}>{number.shown}</dd>
				</div>
			{/each}
		</dl>

		<!-- A panel covers the page's own message. -->
		{#if onclose && notice.problem}
			<WarningBox role="alert" title={notice.problem} />
		{/if}

		{#if sheet}
			<Switch
				label="Meal"
				options={[choice('breakfast'), choice('lunch'), choice('dinner'), choice('snacks')]}
				bind:value={meal}
			/>
			{#if editLabel}
				<!-- Built with `resolve`, then given its query. -->
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="fix" href={resolve(`/foods/${food.source}/${food.id}` as '/') + (back ?? '')}>
					Something wrong? Fix this food
				</a>
			{/if}
		{/if}

		<Button type="submit" size="large" disabled={amount === null || sending}>
			{label ?? `Add to ${MEAL_LABELS[meal!].toLowerCase()}`}
		</Button>

		{#if sheet}
			{#if editLabel || food.source === 'off'}
				<div class={['below', { 'only-fix': food.source !== 'off', 'has-fix': editLabel }]}>
					{@render refreshButton()}
					{@render credit()}
				</div>
			{/if}
		{:else}
			{#if editLabel || food.source === 'off'}
				<div class="more">
					{#if editLabel}
						<Button
							variant="outlined"
							href={`/foods/${food.source}/${food.id}` as PageRouteId}
							query={back}
						>
							{editLabel}
						</Button>
					{/if}
					{@render refreshButton()}
				</div>
			{/if}
			{@render credit()}
		{/if}
	</form>
{/snippet}

{#if onclose}
	<Panel open title={foodName(food)} {detail} {onclose}>{@render contents()}</Panel>
{:else}
	<div class="inline">
		<div>
			<h2>{foodName(food)}</h2>
			<p>{detail}</p>
		</div>
		{@render contents()}
	</div>
{/if}

<style>
	form,
	.inline {
		display: flex;
		flex-direction: column;
		gap: var(--space-3-5);
	}

	h2 {
		font-size: var(--text-heading);
		font-weight: 700;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	h2 + p {
		margin-top: var(--space-1);
	}

	[role='status']:empty {
		display: none;
	}

	dl {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		margin: 0;
		text-align: center;
	}

	/* The number sits above its name. */
	dl div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: flex-end;
	}

	dt {
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	dd {
		margin: 0;
		font-size: var(--text-heading);
		font-weight: 700;
	}

	/* A word is wider than a number. As tall as one, so that the names stay level. */
	dd.unknown {
		font-size: var(--text-body);
		line-height: calc(var(--text-heading) * var(--line-height));
	}

	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.more :global(.button) {
		flex: 1 0 auto;
	}

	/* As tall as anything that's tapped, but no further from what's above and below it. */
	.fix {
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		min-height: var(--tap);
		margin: calc(-1 * var(--space-2)) 0;
		border-radius: var(--radius-input-small);
		font-size: var(--text-label);
		font-weight: 600;
		text-decoration: none;
	}

	/* Hangs from the sheet, so it takes no room from what's above. */
	.below {
		position: absolute;
		top: 100%;
		right: 0;
		left: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: 0 var(--page-side) max(var(--space-5), calc(var(--safe-bottom) + var(--space-2)));
		background: var(--color-card);
	}

	.only-fix {
		display: none;
	}

	/* A short screen has no room for the link above the button, so it starts what's below. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) {
		.fix {
			position: absolute;
			top: 100%;
			left: var(--page-side);
			z-index: 1;
			margin: 0;
		}

		.below {
			display: flex;
			padding-bottom: max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
		}

		.has-fix {
			padding-top: calc(var(--tap) + var(--space-2));
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .below {
			position: static;
			padding: 0;
		}
	}
</style>
