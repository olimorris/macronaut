<!--
	Calories, macros, alcohol and caffeine typed in, without picking a food, to log or to put in a
	saved meal.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import Button from './Button.svelte';
	import { parseNumber } from './format.ts';
	import { MEAL_LABELS, type Meal } from './meals.ts';
	import { TYPED_IN } from './nutrition.ts';
	import type { Fields } from './sender.ts';
	import TextField from './TextField.svelte';

	interface Props {
		/** The meal it's added to, which the button names unless there's a `label`. */
		meal?: Meal;
		label?: string;
		/** What the fields start with, to change values typed before. */
		start?: Partial<Record<'name' | (typeof TYPED_IN)[number], string>>;
		/** Given for something with an amount, which can then be changed too. */
		amount?: { start: string; unit: 'g' | 'ml' };
		/** For values that were already without calories. */
		caloriesOptional?: boolean;
		/** `fields` has `amount` too, if there's an `amount` field. */
		onadd: (name: string, fields: Fields) => Promise<unknown>;
	}

	let { meal, label: action, start, amount, caloriesOptional = false, onadd }: Props = $props();

	const LABELS = {
		calories: 'Calories (kcal)',
		protein: 'Protein (g), optional',
		carbs: 'Carbs (g), optional',
		fat: 'Fat (g), optional',
		alcohol: 'Alcohol (g), optional',
		caffeine: 'Caffeine (mg), optional'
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

<form onsubmit={add} novalidate>
	<h2>Type in calories</h2>
	<TextField variant="form" label="Name, optional" autocomplete="off" bind:value={name} />
	{#if amount}
		<TextField
			variant="form"
			label="Amount ({amount.unit})"
			inputmode="decimal"
			autocomplete="off"
			error={problems.amount}
			bind:value={eaten}
		/>
	{/if}
	{#each TYPED_IN as nutrient (nutrient)}
		<TextField
			variant="form"
			label={LABELS[nutrient]}
			inputmode="decimal"
			autocomplete="off"
			error={problems[nutrient]}
			bind:value={values[nutrient]}
		/>
	{/each}
	<Button type="submit" size="large" disabled={sending}>
		{action ?? `Add to ${MEAL_LABELS[meal!].toLowerCase()}`}
	</Button>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	h2 {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.625rem;
		letter-spacing: -0.02em;
	}
</style>
