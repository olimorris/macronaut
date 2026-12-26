<script lang="ts">
	import { untrack } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import { editable, parseNumber, whole } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import TextField from '#lib/ui/TextField.svelte';

	interface Values {
		calories: number | null;
		protein: number | null;
		carbs: number | null;
		fat: number | null;
	}

	interface Props {
		targets: Values;
		problems?: Partial<Record<keyof Values, string>>;
		saved?: boolean;
	}

	let { targets, problems, saved = false }: Props = $props();

	// Filled in once. After that the fields are the person's, and saving leaves them as typed.
	let typed = $state(
		untrack(() => ({
			calories: editable(targets.calories),
			protein: editable(targets.protein),
			carbs: editable(targets.carbs),
			fat: editable(targets.fat)
		}))
	);

	/** kcal per gram. */
	const PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

	let macros = $derived.by(() => {
		let sum: number | null = null;
		for (const macro of ['protein', 'carbs', 'fat'] as const) {
			const grams = parseNumber(typed[macro]);
			if (grams !== null && !Number.isNaN(grams)) sum = (sum ?? 0) + grams * PER_GRAM[macro];
		}
		return sum;
	});

	const FIELDS = [
		['calories', 'Calories (kcal)'],
		['protein', 'Protein (g)'],
		['carbs', 'Carbs (g)'],
		['fat', 'Fat (g)']
	] as const;
</script>

<form method="POST" action="?/targets" {@attach sendForm({ reset: false })}>
	<h2>Daily targets</h2>
	<div>
		{#each FIELDS as [name, label] (name)}
			<TextField
				variant="row"
				{label}
				{name}
				inputmode="decimal"
				bind:value={typed[name]}
				error={problems?.[name]}
			/>
			{#if name === 'calories' && macros !== null}
				<p>Your macros add up to {whole(macros)} kcal.</p>
			{/if}
		{/each}
	</div>
	<Button type="submit">Save targets</Button>
	<p role="status">{saved ? 'Targets saved. They apply from today.' : ''}</p>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 28rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}

	p {
		margin: 0;
		padding: var(--space-2) 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		text-align: right;
	}

	p:empty {
		padding: 0;
	}
</style>
