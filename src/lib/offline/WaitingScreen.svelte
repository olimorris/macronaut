<!--
	The edit screen for a food that hasn't been sent. It's read from this device, so it works with or
	without a connection. The meal can be changed, and the amount if the food was refused.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import EmptyPage from '#lib/ui/EmptyPage.svelte';
	import EntryScreen from '#lib/ui/EntryScreen.svelte';
	import EntryValues from '#lib/ui/EntryValues.svelte';
	import { amountField, inUnit, readAmount, unitName, type FoodUnit } from '#lib/ui/food-unit.ts';
	import { editable, fine, removeFrom } from '#lib/ui/format.ts';
	import { entrySource, MEAL_OPTIONS } from '#lib/ui/labels.ts';
	import { deleteEntry, moveQuietly } from '#lib/ui/log.svelte.ts';
	import type { Meal } from '#lib/ui/meals.ts';
	import Switch from '#lib/ui/Switch.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import { connection } from './connection.svelte.ts';
	import { entriesOf, readWaiting, resizeRefused } from './send.svelte.ts';
	import { isUnsent, valuesFor, type Waiting } from './waiting.ts';

	interface Props {
		id: string;
		/** Whose device this is. Nobody else's food opens. */
		account: string | null;
		today: string;
		/** What amounts are typed and shown in. */
		foodUnit?: FoodUnit;
	}

	let { id, account, today, foodUnit = 'g' }: Props = $props();

	// The field stays in the unit it opened in.
	const unit = untrack(() => foodUnit);

	const uid = $props.id();

	/**
	 * As it was when this opened. It can be sent while it's on screen, and what's typed still counts.
	 * Undefined until the device has been asked, and null if it isn't waiting here.
	 */
	let entry = $state.raw<Waiting | null>();
	let meal = $state<Meal>('breakfast');
	let amount = $state('');
	let problem = $state<string>();
	let working = $state(false);

	onMount(async () => {
		await readWaiting().catch(() => {});
		const found = entriesOf(account).find((one) => one.id === id);
		if (found && isUnsent(found)) {
			({ meal } = found);
			const { amount: saved, amountUnit } = found.values;
			amount = amountField(saved, amountUnit ?? 'g', unit);
			entry = found;
			return;
		}
		entry = null;
		// It has been sent since the link to it was drawn, so the server has it.
		if (!connection.offline)
			await goto(resolve('/today/entry/[id]', { id }), { replaceState: true });
	});

	let refused = $derived(entry?.state === 'refused');
	let title = $derived(entry?.values.name ?? 'Typed-in calories');
	/** In the middle of a sentence. */
	let what = $derived(entry?.values.name ?? 'typed-in calories');
	let measure = $derived(entry?.values.amountUnit ?? 'g');
	let resized = $derived(amount !== amountField(entry?.values.amount ?? null, measure, unit));
	/** The amount in the field, in g or ml. */
	const read = () => readAmount(amount, measure, unit, entry?.values.amount);
	let values = $derived.by(() => {
		if (!entry) return;
		const typed = resized ? read() : null;
		return typed ? valuesFor(entry.values, typed) : entry.values;
	});
	let about = $derived(
		[
			entry && entrySource({ addedByAi: false, isEstimate: entry.values.isEstimate }),
			!refused && 'Waiting to send.'
		]
			.filter(Boolean)
			.join(' ')
	);

	// Opening the page again, once the connection is back, would lose what's been changed.
	$effect(() => {
		connection.keepPageOpen = working || (!!entry && (meal !== entry.meal || resized));
		return () => (connection.keepPageOpen = false);
	});

	// The address is made with `resolve`, then given its query.
	// eslint-disable-next-line svelte/no-navigation-without-resolve
	const goToDay = () => goto(`${resolve('/')}?day=${entry!.day}`);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!entry) return;
		const typed = read();
		problem = resized && !(typed !== null && typed > 0) ? 'Enter an amount above 0.' : undefined;
		if (problem) return;

		working = true;
		try {
			// Left alone, it keeps the exact amount, which the field rounds.
			if (resized) await resizeRefused(id, typed!);
			if (meal !== entry.meal) {
				const { day, meal: from } = entry;
				const moved = await moveQuietly({
					...{ account: account!, day, id, from, to: meal },
					what
				});
				if (!moved) return;
			}
			await goToDay();
		} finally {
			working = false;
		}
	}

	async function remove() {
		working = true;
		try {
			await deleteEntry({ account: account!, day: entry!.day, id, what }, goToDay);
		} finally {
			working = false;
		}
	}
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

{#snippet reading(label: string, value: string, unit: string)}
	<dl>
		<dt>{label}</dt>
		<dd>
			{#if !value}
				<span class="unknown">Unknown</span>
			{:else}
				<strong>{value}</strong> <span class="unit">{unit}</span>
			{/if}
		</dd>
	</dl>
{/snippet}

{#if entry && values}
	<EntryScreen {title} day={entry.day} {about} form="{uid}-save" disabled={working}>
		{#if refused}
			<WarningBox title="Couldn't be saved">
				{entry.problem?.message}
				{entry.problem?.gone
					? 'Send it again from its day to save it with the values shown here.'
					: 'Save your changes, then send it again from its day.'}
			</WarningBox>
		{/if}

		<form id="{uid}-save" onsubmit={save} novalidate>
			<Switch label="Meal" options={MEAL_OPTIONS} bind:value={meal} />

			{#if entry.values.amount !== null}
				<Card rows>
					{#if refused}
						<TextField
							variant="row"
							label="Amount"
							unit={unitName(measure, unit)}
							inputmode="decimal"
							autocomplete="off"
							error={problem}
							bind:value={amount}
						/>
					{:else}
						{@render reading(
							'Amount',
							unit === 'g'
								? editable(entry.values.amount)
								: fine(inUnit(entry.values.amount, measure, unit)),
							unitName(measure, unit)
						)}
					{/if}
				</Card>
			{/if}

			<EntryValues hint="These can be changed once it's been sent.">
				{#snippet row({ nutrient, label, unit })}
					<!-- One kept by an older version of the app has no alcohol or caffeine. -->
					{@render reading(label, editable(values[nutrient] ?? null), unit)}
				{/snippet}
			</EntryValues>
		</form>

		<Button variant="delete" size="large" disabled={working} onclick={remove}>
			{removeFrom(entry.day, today)}
		</Button>
	</EntryScreen>
{:else if entry === null && connection.offline}
	<EmptyPage icon="offline" title="Entry">
		Changing or removing an entry needs a connection.
		{#snippet buttons()}
			<Button variant="soft" size="large" href="/">Go to Today</Button>
		{/snippet}
	</EmptyPage>
{/if}

<style>
	dl {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--height-button);
		margin: 0;
	}

	dt {
		flex: 1;
		font-weight: 500;
	}

	dd {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
	}

	strong {
		font-size: var(--text-section);
		font-weight: 600;
	}

	.unit {
		min-width: 1.875rem;
		white-space: nowrap;
		color: var(--color-quiet);
	}

	.unknown {
		color: var(--color-quiet);
		font-size: var(--text-label);
	}
</style>
