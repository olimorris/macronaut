<!--
	Calories, macros, alcohol and caffeine typed in, without picking a food, to log or to put in a
	saved meal. It's part of the page, unless there's an `onclose`: then it slides up over it.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import Button from './Button.svelte';
	import { parseNumber } from './format.ts';
	import { notice } from './log.svelte.ts';
	import { MEAL_LABELS, type Meal } from './meals.ts';
	import { TYPED_IN } from './nutrition.ts';
	import Panel from './Panel.svelte';
	import type { Fields } from './sender.ts';
	import TextField from './TextField.svelte';
	import WarningBox from './WarningBox.svelte';

	interface Props {
		/** The meal it's added to, which the button names unless there's a `label`. */
		meal?: Meal;
		label?: string;
		/** What the fields start with, to change values typed before. */
		start?: Partial<Record<'name' | (typeof TYPED_IN)[number], string>>;
		/**
		 * Given for something with an amount, which can then be changed too. `unit` is what it's typed
		 * in, such as "g" or "fl oz".
		 */
		amount?: { start: string; unit: string };
		/** For values that were already without calories. */
		caloriesOptional?: boolean;
		/** `fields` has `amount` too, if there's an `amount` field. */
		onadd: (name: string, fields: Fields) => Promise<unknown>;
		onclose?: () => void;
	}

	let {
		meal,
		label: action,
		start,
		amount,
		caloriesOptional = false,
		onadd,
		onclose
	}: Props = $props();

	const TITLE = 'Type in calories';
	const ROWS = {
		calories: ['Calories', 'kcal'],
		protein: ['Protein', 'g'],
		carbs: ['Carbs', 'g'],
		fat: ['Fat', 'g'],
		alcohol: ['Alcohol', 'g'],
		caffeine: ['Caffeine', 'mg']
	};

	// The form is made again for each item, so these only need the first values.
	let name = $state(untrack(() => start?.name ?? ''));
	let eaten = $state(untrack(() => amount?.start ?? ''));
	let values = $state(
		untrack(
			() =>
				Object.fromEntries(
					TYPED_IN.map((nutrient) => [nutrient, start?.[nutrient] ?? ''])
				) as Record<(typeof TYPED_IN)[number], string>
		)
	);
	let problems = $state<Partial<Record<keyof typeof values | 'amount', string>>>({});
	let sending = $state(false);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		problems = {};
		for (const nutrient of TYPED_IN) {
			const value = parseNumber(values[nutrient]);
			if (Number.isNaN(value)) problems[nutrient] = 'Enter a number.';
			else if (value === null && nutrient === 'calories' && !caloriesOptional) {
				problems[nutrient] = 'Enter calories.';
			}
		}
		if (amount && !((parseNumber(eaten) ?? 0) > 0)) problems.amount = 'Enter an amount above 0.';
		if (Object.keys(problems).length > 0) return;

		sending = true;
		await onadd(name.trim() || 'typed-in calories', [
			['name', name.trim()],
			...TYPED_IN.map((nutrient): [string, string] => [nutrient, values[nutrient].trim()]),
			...(amount ? ([['amount', eaten.trim()]] satisfies Fields) : [])
		]);
		sending = false;
	}
</script>

{#snippet contents()}
	<form onsubmit={add} novalidate>
		<TextField variant="form" label="Name, optional" autocomplete="off" bind:value={name} />
		<div class="values">
			{#if amount}
				<TextField
					variant="row"
					label="Amount"
					unit={amount.unit}
					inputmode="decimal"
					autocomplete="off"
					error={problems.amount}
					bind:value={eaten}
				/>
			{/if}
			{#each TYPED_IN as nutrient (nutrient)}
				<TextField
					variant="row"
					label={ROWS[nutrient][0]}
					unit={ROWS[nutrient][1]}
					placeholder="Unknown"
					inputmode="decimal"
					autocomplete="off"
					error={problems[nutrient]}
					bind:value={values[nutrient]}
				/>
			{/each}
		</div>
		<p>Leave a value empty if you don't know it.</p>
		<!-- A panel covers the page's own message. -->
		{#if onclose && notice.problem}
			<WarningBox role="alert" title={notice.problem} />
		{/if}
		<Button type="submit" size="large" disabled={sending}>
			{action ?? `Add to ${MEAL_LABELS[meal!].toLowerCase()}`}
		</Button>
	</form>
{/snippet}

{#if onclose}
	<Panel open title={TITLE} {onclose}>{@render contents()}</Panel>
{:else}
	<div class="inline">
		<h2>{TITLE}</h2>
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
	}

	/* One short form, so its rows need no lines between them. */
	.values :global(.row) {
		border-bottom: 0;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}
</style>
