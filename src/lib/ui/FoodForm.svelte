<!--
	A food's name and label values, for creating a food, editing one, or fixing an Open Food Facts
	food. The server reads it with `foods/form.ts`.
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { lostConnection } from '#lib/offline/connection.svelte.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import Button from './Button.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import { editable, parseNumber } from './format.ts';
	import { wasLost } from './forms.ts';
	import { forAmount } from './portion.ts';
	import Switch from './Switch.svelte';
	import TextField from './TextField.svelte';

	type Food = Omit<FoodResult, 'id' | 'source'>;

	interface Props {
		/** The form action it's sent to. */
		action: string;
		/** A fix covers the name, unit and nutrition only, so it has no portions or barcode. */
		kind?: 'created' | 'off';
		/** What's being changed. Without it, the fields start empty. */
		food?: Food;
		/** Filled in for a new food, such as one that was just scanned. */
		barcode?: string;
		submit: string;
		/** Called with the action's answer. Without it, the action is expected to redirect. */
		onsaved?: (data: Record<string, unknown>) => void;
		heading?: Snippet;
	}

	let {
		action,
		kind = 'created',
		food,
		barcode: scanned,
		submit,
		onsaved,
		heading
	}: Props = $props();

	const NUMBERS = [
		['calories', 'Calories (kcal)'],
		['protein', 'Protein (g)'],
		['carbs', 'Carbs (g)'],
		['fat', 'Fat (g)'],
		['saturatedFat', 'Saturated fat (g)'],
		['sugar', 'Sugar (g)'],
		['fibre', 'Fibre (g)'],
		['salt', 'Salt (g)'],
		['alcohol', 'Alcohol (g)'],
		['caffeine', 'Caffeine (mg)']
	] as const;

	type Nutrient = (typeof NUMBERS)[number][0];

	// The form is made again for each food, so these only need the first values.
	const first = untrack(() => food);
	let name = $state(first?.name ?? '');
	let per = $state<'g' | 'ml'>(first?.per ?? 'g');
	let basis = $state<'100' | 'serving'>('100');
	let serving = $state('');
	let barcode = $state(untrack(() => first?.barcode ?? scanned ?? ''));
	let typed = $state<Partial<Record<Nutrient, string>>>({});
	let portions = $state(
		(first?.portions ?? []).map((portion, key) => ({
			key,
			name: portion.name,
			amount: editable(portion.multiplier * 100)
		}))
	);
	let nextKey = portions.length;

	let problems = $state<Record<string, string>>({});
	let failed = $state('');
	let sending = $state(false);

	/** How much the values on screen are for, or null until a serving's weight is typed. */
	let weight = $derived.by(() => {
		if (basis === '100') return 100;
		const size = parseNumber(serving);
		return size !== null && size > 0 ? size : null;
	});

	/** What a field shows: what was typed, or else the food's value for the chosen basis. */
	const shown = (nutrient: Nutrient) =>
		typed[nutrient] ??
		(weight === null ? '' : editable(forAmount(food?.[nutrient] ?? null, weight)));
</script>

<form
	method="POST"
	{action}
	novalidate
	{@attach enhance(({ formElement }) => {
		sending = true;
		problems = {};
		failed = '';
		return async ({ result }) => {
			if (result.type === 'failure') {
				problems = (result.data?.problems ?? {}) as Record<string, string>;
				await tick();
				formElement.querySelector<HTMLElement>('[aria-invalid]')?.focus();
			} else if (result.type === 'error') {
				// Stays on the form, so that what was typed isn't lost.
				failed = "Couldn't save. Check your connection, then try again.";
				if (wasLost(result)) await lostConnection();
			} else if (result.type === 'success' && onsaved) {
				onsaved(result.data ?? {});
			} else {
				await applyAction(result);
			}
			sending = false;
		};
	})}
>
	{@render heading?.()}

	<TextField
		variant="form"
		label="Name"
		name="name"
		autocomplete="off"
		error={problems.name}
		bind:value={name}
	/>
	<Switch
		label="Measured in"
		name="per"
		options={[
			{ value: 'g', label: 'Grams (g)' },
			{ value: 'ml', label: 'Millilitres (ml)' }
		]}
		bind:value={per}
	/>
	<Switch
		label="The values are"
		name="basis"
		options={[
			{ value: '100', label: `Per 100 ${per}` },
			{ value: 'serving', label: 'Per serving' }
		]}
		bind:value={basis}
	/>
	{#if basis === 'serving'}
		<TextField
			variant="form"
			label="One serving ({per})"
			name="serving"
			inputmode="decimal"
			autocomplete="off"
			error={problems.serving}
			bind:value={serving}
		/>
	{/if}

	<p>Copy what's on the label. Leave a value empty if you don't know it.</p>
	{#each NUMBERS as [nutrient, label] (nutrient)}
		<TextField
			variant="form"
			{label}
			name={nutrient}
			inputmode="decimal"
			autocomplete="off"
			error={problems[nutrient]}
			bind:value={() => shown(nutrient), (value) => (typed[nutrient] = value)}
		/>
	{/each}

	{#if kind === 'created'}
		<fieldset>
			<legend>Portions, optional</legend>
			<p>Such as "1 slice", with what it weighs.</p>
			{#each portions as portion, row (portion.key)}
				<div class="portion">
					<div class="fields">
						<TextField
							variant="form"
							label="Portion name"
							name="portion-name"
							autocomplete="off"
							error={problems[`portion-name-${row}`]}
							bind:value={portion.name}
						/>
						<TextField
							variant="form"
							label="Size ({per})"
							name="portion-amount"
							inputmode="decimal"
							autocomplete="off"
							error={problems[`portion-amount-${row}`]}
							bind:value={portion.amount}
						/>
					</div>
					<Button
						variant="round"
						label="Remove portion {portion.name}"
						onclick={() => {
							portions.splice(row, 1);
							// The problems are by row, and the rows have moved.
							problems = {};
						}}
					>
						<CloseIcon />
					</Button>
				</div>
			{/each}
			<Button
				variant="outlined"
				onclick={() => portions.push({ key: nextKey++, name: '', amount: '' })}
			>
				Add a portion
			</Button>
		</fieldset>

		<TextField
			variant="form"
			label="Barcode, optional"
			name="barcode"
			inputmode="numeric"
			autocomplete="off"
			error={problems.barcode}
			bind:value={barcode}
		/>
	{/if}

	<div class="failed" role="alert">{failed}</div>
	<Button type="submit" size="large" disabled={sending}>{submit}</Button>
</form>

<style>
	form,
	fieldset {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-size: var(--text-large);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	.portion {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
	}

	.fields {
		display: grid;
		flex: 1;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: var(--space-2);
	}

	/* Level with the inputs, under their labels. */
	.portion > :global(.button) {
		margin-top: var(--space-7);
	}

	.failed {
		font-size: var(--text-base);
		font-weight: 600;
	}

	.failed:empty {
		display: none;
	}
</style>
