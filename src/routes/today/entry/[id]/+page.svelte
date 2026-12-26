<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import { dayTitle, editable } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import { entryLabel } from '#lib/ui/labels.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data, form } = $props();

	const FIELDS = [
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

	let entry = $derived(data.entry);
	let back = $derived(`${resolve('/')}?day=${entry.day}`);
	let label = $derived(entryLabel(entry));
	let title = $derived(entry.name ?? 'Typed-in calories');
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<PageHeader {title}>
	{#snippet actions()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="close" href={back} aria-label="Close"><CloseIcon /></a>
	{/snippet}
</PageHeader>

<!-- Keyed, so the fields start again if this page moves to another entry. -->
{#key entry.id}
	<form method="POST" action="?/save" {@attach sendForm()}>
		<p>{dayTitle(entry.day, 'long')}{label ? `. ${label}.` : ''}</p>

		<Switch
			label="Meal"
			name="meal"
			options={[
				{ value: 'breakfast', label: 'Breakfast' },
				{ value: 'lunch', label: 'Lunch' },
				{ value: 'dinner', label: 'Dinner' },
				{ value: 'snacks', label: 'Snacks' }
			]}
			value={entry.meal}
		/>

		<div>
			{#if entry.amount !== null}
				<input type="hidden" name="shown-amount" value={editable(entry.amount)} />
				<TextField
					variant="row"
					label="Amount ({entry.amountUnit})"
					name="amount"
					inputmode="decimal"
					value={editable(entry.amount)}
					error={form?.problems.amount}
				/>
				<p>Change the amount and the values below scale with it. Values you type are kept.</p>
			{/if}
			{#each FIELDS as [nutrient, label] (nutrient)}
				<input type="hidden" name="shown-{nutrient}" value={editable(entry[nutrient])} />
				<TextField
					variant="row"
					{label}
					name={nutrient}
					inputmode="decimal"
					placeholder="Unknown"
					value={editable(entry[nutrient])}
					error={form?.problems[nutrient]}
				/>
			{/each}
		</div>

		<Button type="submit" size="large">Save</Button>
	</form>

	<form method="POST" action="?/remove" {@attach sendForm()}>
		<Button type="submit" variant="outlined" size="large">Remove entry</Button>
	</form>
{/key}

<Notice />

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: 28rem;
	}

	p {
		margin: 0;
		padding: var(--space-2) 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	.close {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}
</style>
