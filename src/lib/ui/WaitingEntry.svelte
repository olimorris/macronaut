<!-- Under a food that hasn't been sent: says so, or why it was refused, with what can be done. -->
<script lang="ts">
	import { removeEntries, retryEntry } from '#lib/offline/send.svelte.ts';
	import type { Waiting } from '#lib/offline/waiting.ts';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import { notice } from './log.svelte.ts';

	let { entry }: { entry: Waiting } = $props();

	let name = $derived(entry.values.name ?? 'Typed-in calories');
	let working = $state(false);

	async function sendAgain() {
		working = true;
		await retryEntry(entry.id).catch(() => {});
		working = false;
	}

	async function remove() {
		working = true;
		// It would go on saying it was added, and offering to undo that.
		if (notice.added?.ids.includes(entry.id)) notice.added = null;
		await removeEntries([entry.id]).catch(() => {});
		working = false;
	}
</script>

{#if entry.state === 'refused'}
	<div class="refused">
		<p class="state bad"><Icon name="warning" size={20} /> Couldn't be saved</p>
		<p class="why">
			{entry.problem?.message}
			{#if entry.problem?.gone}
				Send it again to save it with the values shown here.
			{/if}
		</p>
		<Button variant="soft" aria-label="Send again, {name}" disabled={working} onclick={sendAgain}>
			Send again
		</Button>
		<Button variant="outlined" aria-label="Discard {name}" disabled={working} onclick={remove}>
			Discard
		</Button>
	</div>
{:else}
	<div class="waiting">
		<span class="state"><Icon name="clock" size={16} /> Waiting to send</span>
		<button type="button" aria-label="Remove {name}" disabled={working} onclick={remove}>
			Remove
		</button>
	</div>
{/if}

<style>
	.waiting,
	.refused {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: 2px var(--space-3) var(--space-2) 0;
		text-align: left;
	}

	.refused {
		flex-wrap: wrap;
	}

	p {
		width: 100%;
		margin: 0;
	}

	.state {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--text-second);
		font-weight: 600;
	}

	.bad {
		color: var(--color-danger);
	}

	.why {
		font-size: var(--text-second);
	}

	button {
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: transparent;
		color: var(--color-main);
		font-size: var(--text-label);
		font-weight: 600;
	}
</style>
