<!-- The button that marks the day on Today complete, or a panel that says it is, with Undo. -->
<script lang="ts">
	import { tick } from 'svelte';
	import type { DayData } from '#lib/server/offline/days.ts';
	import Button from './Button.svelte';
	import { completeIcon } from './DayHeader.svelte';
	import { markDay } from './log.svelte.ts';

	interface Props {
		data: Pick<DayData, 'day' | 'today' | 'markedComplete'>;
		account: string;
		offline: boolean;
	}

	let { data, account, offline }: Props = $props();

	let marked = $derived(data.markedComplete);
	let saving = $state(false);
	let box = $state<HTMLElement>();

	async function mark() {
		saving = true;
		await markDay(account, data.day, !marked);
		saving = false;
		await tick();
		// The button that was pressed has gone, and the focus with it.
		if (document.activeElement === document.body) box?.querySelector('button')?.focus();
	}
</script>

<!-- A later day can only have a mark after travelling west. -->
{#if marked || data.day <= data.today}
	<div class={['mark', { marked }]} bind:this={box}>
		<!-- Always here, because screen readers only announce changes to a region they know about. -->
		<div class="says" role="status">
			{#if marked}
				{@render completeIcon(24)}
				<p>
					<strong>Day complete</strong>
					<span>{offline ? 'Undoing this needs a connection' : 'You can still change it'}</span>
				</p>
			{/if}
		</div>
		{#if marked && !offline}
			<Button variant="outlined" disabled={saving} onclick={mark}>
				<span>Undo<span class="visually-hidden"> marking this day complete</span></span>
			</Button>
		{:else if !marked && !offline}
			<Button variant="soft" size="large" class="whole" disabled={saving} onclick={mark}>
				{@render completeIcon(24)} Mark day complete
			</Button>
		{:else if !marked}
			<p class="needs">Marking a day complete needs a connection</p>
		{/if}
	</div>
{/if}

<style>
	.marked {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
		border-radius: var(--radius-button);
		background: var(--color-tint);
		box-shadow: inset 0 0 0 2px var(--color-main);
	}

	.marked .says {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.625rem;
		min-width: 0;
	}

	.says :global(svg) {
		flex: none;
		color: var(--color-main);
	}

	p {
		margin: 0;
	}

	strong,
	.says span {
		display: block;
	}

	strong {
		font-weight: 700;
	}

	.says span {
		font-size: var(--text-second);
	}

	.mark :global(.whole) {
		width: 100%;
	}

	.needs {
		color: var(--color-quiet);
		text-align: center;
	}
</style>
