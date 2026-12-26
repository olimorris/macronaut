<!-- Calories and macros typed in, without picking a food. -->
<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { parseNumber } from '#lib/ui/format.ts';
	import { MEAL_LABELS, type Meal } from '#lib/ui/meals.ts';
	import type { Fields } from '#lib/ui/sender.ts';
	import TextField from '#lib/ui/TextField.svelte';

	interface Props {
		meal: Meal;
		onadd: (name: string, fields: Fields) => Promise<unknown>;
	}

	let { meal, onadd }: Props = $props();

	const NUMBERS = [
		['calories', 'Calories (kcal)'],
		['protein', 'Protein (g), optional'],
		['carbs', 'Carbs (g), optional'],
		['fat', 'Fat (g), optional']
	] as const;

	let name = $state('');
	let values = $state({ calories: '', protein: '', carbs: '', fat: '' });
	let problems = $state<Partial<Record<keyof typeof values, string>>>({});
	let sending = $state(false);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		problems = {};
		for (const [nutrient] of NUMBERS) {
			const value = parseNumber(values[nutrient]);
			if (Number.isNaN(value)) problems[nutrient] = 'Enter a number.';
			else if (value === null && nutrient === 'calories') problems[nutrient] = 'Enter calories.';
		}
		if (Object.keys(problems).length > 0) return;

		sending = true;
		await onadd(name.trim() || 'typed-in calories', [
			['name', name.trim()],
			...NUMBERS.map(([nutrient]): [string, string] => [nutrient, values[nutrient].trim()])
		]);
		sending = false;
	}
</script>

<form onsubmit={add} novalidate>
	<h2>Type in calories</h2>
	<TextField variant="form" label="Name, optional" autocomplete="off" bind:value={name} />
	{#each NUMBERS as [nutrient, label] (nutrient)}
		<TextField
			variant="form"
			{label}
			inputmode="decimal"
			autocomplete="off"
			error={problems[nutrient]}
			bind:value={values[nutrient]}
		/>
	{/each}
	<Button type="submit" size="large" disabled={sending}>
		Add to {MEAL_LABELS[meal].toLowerCase()}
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
