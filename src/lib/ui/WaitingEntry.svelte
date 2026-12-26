<!-- Under an entry that hasn't been sent: says so, or why it was refused, with what can be done. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { fixEntry, removeEntries } from '#lib/offline/send.svelte.ts';
	import type { Waiting } from '#lib/offline/waiting.ts';
	import Button from './Button.svelte';
	import { editable, parseNumber } from './format.ts';
	import { notice } from './log.svelte.ts';
	import { MEAL_LABELS, MEALS } from './meals.ts';
	import TextField from './TextField.svelte';

	let { entry }: { entry: Waiting } = $props();

	const uid = $props.id();

	let name = $derived(entry.values.name ?? 'Typed-in calories');
	let shownAmount = $derived(editable(entry.values.amount));

	// The form is made again for each entry, so these only need the first values.
	let meal = $state(untrack(() => entry.meal));
	let amount = $state(untrack(() => shownAmount));
	let problem = $state<string>();
	let working = $state(false);

	async function sendAgain(event: SubmitEvent) {
		event.preventDefault();
		const typed = parseNumber(amount);
		const hasAmount = entry.values.amount !== null;
		problem = hasAmount && !(typed !== null && typed > 0) ? 'Enter an amount above 0.' : undefined;
		if (problem) return;

		working = true;
		await fixEntry(entry.id, {
			meal,
			// Left alone, it keeps the exact amount, which the field rounds.
			amount: hasAmount && amount !== shownAmount ? typed! : undefined,
			asTyped: entry.problem?.gone ?? false
		});
		working = false;
	}

	async function remove() {
		working = true;
		// It would go on saying it was added, and offering to undo that.
		if (notice.added?.ids.includes(entry.id)) notice.added = null;
		await removeEntries([entry.id]);
		working = false;
	}
</script>

{#if entry.state === 'refused'}
	<form onsubmit={sendAgain} novalidate>
		<p>
			<strong>Couldn't be saved.</strong>
			{entry.problem?.message}
			{#if entry.problem?.gone}
				You can still save it, with the values shown here.
			{/if}
		</p>
		<label for="{uid}-meal">Meal</label>
		<select id="{uid}-meal" bind:value={meal}>
			{#each MEALS as option (option)}
				<option value={option}>{MEAL_LABELS[option]}</option>
			{/each}
		</select>
		{#if entry.values.amount !== null}
			<TextField
				variant="form"
				label="Amount ({entry.values.amountUnit})"
				inputmode="decimal"
				autocomplete="off"
				error={problem}
				bind:value={amount}
			/>
		{/if}
		<div class="buttons">
			<Button type="submit" disabled={working}>
				{entry.problem?.gone ? 'Save with these values' : 'Send again'}
			</Button>
			<Button variant="outlined" aria-label="Discard {name}" disabled={working} onclick={remove}>
				Discard
			</Button>
		</div>
	</form>
{:else}
	<div class="waiting">
		<span>Waiting to send</span>
		<button type="button" aria-label="Remove {name}" disabled={working} onclick={remove}>
			Remove
		</button>
	</div>
{/if}

<style>
	.waiting {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		color: var(--color-quiet);
		font-size: var(--text-small);
	}

	button {
		min-height: var(--tap);
		padding: 0 0 0 var(--space-4);
		border: 0;
		background: transparent;
		color: var(--color-accent);
		font-weight: 600;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
		padding: var(--space-4);
		border-radius: var(--radius-medium);
		background: var(--color-soft);
		font-size: var(--text-base);
		text-align: left;
	}

	p {
		margin: 0;
		color: var(--color-text);
		line-height: 1.4;
	}

	select {
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-line);
		border-radius: var(--radius-small);
		background: var(--color-bg);
		color: var(--color-text);
		font-size: var(--text-medium);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
