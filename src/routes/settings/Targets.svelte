<script lang="ts">
	import { untrack } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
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
		['calories', 'Calories', 'kcal'],
		['protein', 'Protein', 'g'],
		['carbs', 'Carbs', 'g'],
		['fat', 'Fat', 'g']
	] as const;
</script>

<form method="POST" action="?/targets" {@attach sendForm({ reset: false })}>
	<h2>Daily targets</h2>
	<Card rows>
		{#each FIELDS as [name, label, unit] (name)}
			<TextField
				variant="row"
				{label}
				{unit}
				{name}
				inputmode="decimal"
				autocomplete="off"
				bind:value={typed[name]}
				error={problems?.[name]}
			/>
		{/each}
	</Card>
	{#if macros !== null}
		<p>Your macros add up to {whole(macros)} kcal.</p>
	{/if}
	<p>A change starts today. Earlier days keep their own targets.</p>
	<Button type="submit" variant="soft" size="large">Save targets</Button>
	<p class="saved" role="status">{saved ? 'Targets saved. They apply from today.' : ''}</p>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	p + p {
		margin-top: calc(var(--space-1) - var(--gap-cards));
	}

	.saved {
		color: var(--color-text);
		font-size: var(--text-label);
		font-weight: 600;
		text-align: center;
	}

	/* Hidden from sight only, because screen readers have to know about it before it changes. */
	.saved:empty {
		position: absolute;
	}
</style>
