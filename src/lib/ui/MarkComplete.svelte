<!-- Says whether the day on Today is marked complete, with the button to mark it or undo that. -->
<script lang="ts">
	import type { DayData } from '#lib/server/offline/days.ts';
	import Button from './Button.svelte';
	import CheckIcon from './CheckIcon.svelte';
	import { markDay } from './log.svelte.ts';

	interface Props {
		data: Pick<DayData, 'day' | 'today' | 'markedComplete'>;
		account: string;
		offline: boolean;
	}

	let { data, account, offline }: Props = $props();

	let marked = $derived(data.markedComplete);
	let saving = $state(false);

	async function mark() {
		saving = true;
		await markDay(account, data.day, !marked);
		saving = false;
	}
</script>

<!-- A later day can only have a mark after travelling west. -->
{#if marked || data.day <= data.today}
	<div class="mark">
		<!-- Always here, because screen readers only announce changes to a region they know about. -->
		<p class={{ marked }} role="status">
			{#if marked}
				<CheckIcon /> Day marked complete
			{/if}
		</p>
		{#if offline}
			<p class="quiet">
				{marked ? 'Undoing this needs a connection' : 'Marking a day complete needs a connection'}
			</p>
		{:else}
			<Button variant="outlined" disabled={saving} onclick={mark}>
				{#if marked}
					<span>Undo<span class="visually-hidden"> marking this day complete</span></span>
				{:else}
					Mark day complete
				{/if}
			</Button>
		{/if}
	</div>
{/if}

<style>
	.mark {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		/* No gap across, because the first item is empty until the day is marked. */
		row-gap: var(--space-2);
		min-height: var(--tap);
	}

	p {
		margin: 0;
		font-size: var(--text-base);
		line-height: 1.4;
	}

	.marked {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-right: var(--space-4);
		font-weight: 600;
	}

	.marked :global(svg) {
		flex: none;
		color: var(--color-accent);
	}

	/* In the same place whether it marks the day or undoes that. */
	.mark :global(.button) {
		margin-left: auto;
	}

	.quiet {
		color: var(--color-quiet);
	}
</style>
