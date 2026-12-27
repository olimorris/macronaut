<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import EntryScreen from '#lib/ui/EntryScreen.svelte';
	import EntryValues from '#lib/ui/EntryValues.svelte';
	import { editable, removeFrom } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import { entrySource, MEAL_OPTIONS } from '#lib/ui/labels.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data, form } = $props();

	const uid = $props.id();

	let entry = $derived(data.entry);
	let title = $derived(entry.name ?? 'Typed-in calories');
	let about = $derived(
		entrySource({ addedByAi: entry.addedBy === 'ai', isEstimate: entry.isEstimate })
	);
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<!-- Keyed, so the fields start again if this page moves to another entry. -->
{#key entry.id}
	<EntryScreen {title} day={entry.day} {about} form="{uid}-save">
		<form id="{uid}-save" method="POST" action="?/save" {@attach sendForm()}>
			<Switch label="Meal" name="meal" options={MEAL_OPTIONS} value={entry.meal} />

			{#if entry.amount !== null}
				<input type="hidden" name="shown-amount" value={editable(entry.amount)} />
				<Card rows>
					<TextField
						variant="row"
						label="Amount"
						unit={entry.amountUnit!}
						name="amount"
						inputmode="decimal"
						autocomplete="off"
						value={editable(entry.amount)}
						error={form?.problems.amount}
					/>
				</Card>
			{/if}

			<EntryValues
				hint={entry.amount === null ? undefined : 'Change the amount and these scale with it.'}
			>
				{#snippet row({ nutrient, label, unit })}
					<input type="hidden" name="shown-{nutrient}" value={editable(entry[nutrient])} />
					<TextField
						variant="row"
						{label}
						{unit}
						name={nutrient}
						inputmode="decimal"
						autocomplete="off"
						placeholder="Unknown"
						value={editable(entry[nutrient])}
						error={form?.problems[nutrient]}
					/>
				{/snippet}
			</EntryValues>
		</form>

		<form method="POST" action="?/remove" {@attach sendForm()}>
			<Button type="submit" variant="delete" size="large">
				{removeFrom(entry.day, data.today)}
			</Button>
		</form>
	</EntryScreen>
{/key}

<Notice />
