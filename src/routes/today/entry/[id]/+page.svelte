<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import EntryScreen from '#lib/ui/EntryScreen.svelte';
	import EntryValues from '#lib/ui/EntryValues.svelte';
	import { amountField, unitName } from '#lib/ui/food-unit.ts';
	import { editable, removeFrom } from '#lib/ui/format.ts';
	import { sendForm } from '#lib/ui/forms.ts';
	import { entrySource, MEAL_OPTIONS } from '#lib/ui/labels.ts';
	import { addToLog, deleteEntry } from '#lib/ui/log.svelte.ts';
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
	let removing = $state(false);
	let copying = $state(false);

	/** Adds the food to the same meal today, then goes back to its day, where the message has Undo. */
	async function copyToToday() {
		const { id, userId, day, meal, name } = entry;
		copying = true;
		try {
			const added = await addToLog({
				action: 'copy',
				account: String(userId),
				day: data.today,
				meal,
				what: `${name ?? 'typed-in calories'} to today`,
				fields: [['from', id]],
				showOn: day
			});
			// The address is made with `resolve`, then given its query.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			if (added) await goto(resolve('/') + `?day=${day}`);
		} finally {
			copying = false;
		}
	}

	/** Goes back to the day, where the message has Undo. Without a script, the form does the rest. */
	async function remove(event: SubmitEvent) {
		event.preventDefault();
		const { id, day, name } = entry;
		const query = day === data.today ? '' : `?day=${day}`;
		removing = true;
		try {
			await deleteEntry(
				{ account: String(entry.userId), day, id, what: name ?? 'typed-in calories' },
				// The address is made with `resolve`, then given its query.
				// eslint-disable-next-line svelte/no-navigation-without-resolve
				() => goto(resolve('/') + query)
			);
		} finally {
			removing = false;
		}
	}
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
				{const shown = $derived(amountField(entry.amount, entry.amountUnit!, data.foodUnit))}
				<input type="hidden" name="unit" value={data.foodUnit} />
				<input type="hidden" name="shown-amount" value={shown} />
				<Card rows>
					<TextField
						variant="row"
						label="Amount"
						unit={unitName(entry.amountUnit!, data.foodUnit)}
						name="amount"
						inputmode="decimal"
						autocomplete="off"
						value={shown}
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

		{#if entry.day < data.today}
			<Button variant="outlined" size="large" disabled={copying || removing} onclick={copyToToday}>
				Copy to today
			</Button>
		{/if}

		<form method="POST" action="?/remove" onsubmit={remove}>
			<Button type="submit" variant="delete" size="large" disabled={copying || removing}>
				{removeFrom(entry.day, data.today)}
			</Button>
		</form>
	</EntryScreen>
{/key}

<Notice />
